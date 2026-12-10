// Spielt supabase/seed/catalog.json in die Supabase-Datenbank ein (Teams, Folgen, Besetzung).
// Mehrfaches Ausführen ist unbedenklich: vorhandene Einträge werden aktualisiert.
//
// Der Secret-Key wird nur als Umgebungsvariable übergeben und nie in eine Datei geschrieben:
//   $env:SUPABASE_SECRET_KEY = "sb_secret_..."
//   npm run catalog:import
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createClient } from '@supabase/supabase-js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CATALOG = path.join(ROOT, 'supabase', 'seed', 'catalog.json');
const CHUNK = 200;

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !secretKey) {
  console.error('EXPO_PUBLIC_SUPABASE_URL (aus .env) und SUPABASE_SECRET_KEY (Umgebungsvariable) müssen gesetzt sein.');
  process.exit(1);
}

const supabase = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const catalog = JSON.parse(fs.readFileSync(CATALOG, 'utf8'));

// 1. Teams
const { data: teamRows, error: teamError } = await supabase
  .from('teams')
  .upsert(catalog.teams, { onConflict: 'name' })
  .select('id, name');
fail(teamError, 'Teams');
const teamIdByName = new Map(teamRows.map((team) => [team.name, team.id]));
console.log(`Teams: ${teamRows.length}`);

// 2. Folgen
const episodeIdByKey = new Map();
for (const chunk of chunks(catalog.episodes, CHUNK)) {
  const rows = chunk.map((episode) => ({
    episode_number: episode.episode_number,
    episode_suffix: episode.episode_suffix,
    orf_exclusive: episode.orf_exclusive,
    title: episode.title,
    broadcaster: episode.broadcaster,
    air_date: episode.air_date,
    investigators: episode.investigators,
    notes: episode.notes,
    wikipedia_title: episode.wikipedia_title,
  }));
  const { data, error } = await supabase
    .from('episodes')
    .upsert(rows, { onConflict: 'episode_number,episode_suffix' })
    .select('id, episode_number, episode_suffix');
  fail(error, 'Folgen');
  for (const row of data) episodeIdByKey.set(`${row.episode_number}${row.episode_suffix}`, row.id);
}
console.log(`Folgen: ${episodeIdByKey.size}`);

// 3. Team-Zuordnungen und Besetzung: je Folge komplett ersetzen
const episodeIds = [...episodeIdByKey.values()];
const idOf = (episode) => episodeIdByKey.get(`${episode.episode_number}${episode.episode_suffix}`);

const teamRowsOfEpisodes = catalog.episodes.flatMap((episode) =>
  episode.teams.map((entry, index) => {
    const teamId = teamIdByName.get(entry.team);
    if (!teamId) fail({ message: `Team "${entry.team}" fehlt` }, 'Team-Zuordnung');
    return { episode_id: idOf(episode), team_id: teamId, position: index + 1, city: entry.city };
  })
);
const castRows = catalog.episodes.flatMap((episode) =>
  episode.cast.map((entry, index) => ({
    episode_id: idOf(episode),
    position: index + 1,
    actor: entry.actor,
    role: entry.role,
  }))
);

for (const [table, rows, label] of [
  ['episode_teams', teamRowsOfEpisodes, 'Team-Zuordnungen'],
  ['episode_cast', castRows, 'Besetzungseinträge'],
]) {
  for (const chunk of chunks(episodeIds, CHUNK)) {
    const { error } = await supabase.from(table).delete().in('episode_id', chunk);
    fail(error, `${label} löschen`);
  }
  for (const chunk of chunks(rows, 1000)) {
    const { error } = await supabase.from(table).insert(chunk);
    fail(error, `${label} einfügen`);
  }
  console.log(`${label}: ${rows.length}`);
}

// 4. Teams entfernen, die es im Katalog nicht mehr gibt (z. B. nach Aufteilung in Besetzungen).
//    Bewertungen hängen an Folgen, nicht an Teams – es gehen keine Nutzerdaten verloren.
const catalogTeamNames = new Set(catalog.teams.map((team) => team.name));
const { data: allTeams, error: listError } = await supabase.from('teams').select('id, name');
fail(listError, 'Teams lesen');
const obsolete = allTeams.filter((team) => !catalogTeamNames.has(team.name));
if (obsolete.length > 0) {
  const { error } = await supabase.from('teams').delete().in('id', obsolete.map((team) => team.id));
  fail(error, 'Alte Teams löschen');
}
console.log(`Entfernte Teams: ${obsolete.length}${obsolete.length ? ` (${obsolete.map((team) => team.name).join(', ')})` : ''}`);
console.log('Import abgeschlossen.');

function fail(error, step) {
  if (!error) return;
  console.error(`Fehler bei "${step}": ${error.message}`);
  process.exit(1);
}

function chunks(items, size) {
  const result = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}
