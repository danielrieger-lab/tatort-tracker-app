// Lädt Teambilder nach Supabase Storage (Bucket "team-images") und trägt sie bei den Teams ein.
// Die App holt sich die Bilder von dort – für neue Bilder ist kein neuer App-Build nötig.
//
//   $env:SUPABASE_SECRET_KEY = "sb_secret_..."
//   npm run catalog:team-images -- "C:\Pfad\zu\den\Teambildern"
//   npm run catalog:team-images -- "C:\Pfad\zu\den\Teambildern" --ersetzen
//
// - Der Ordner enthält .webp-Dateien (1600 × 1131), Dateiname = Teamname in Kleinbuchstaben,
//   ohne Akzente, Leerzeichen als "-", z. B. "Thiel und Boerne" -> thiel-und-boerne.webp.
//   Abweichungen stehen in scripts/catalog/team-images.json.
// - Ohne --ersetzen: Nur die Teams im Ordner bekommen ein (neues) Bild, alle anderen behalten ihres.
//   Mit --ersetzen: Teams ohne Bild im Ordner verlieren ihr Bild.
// - Gespeichert wird als <name>-<hash>.webp; ein geändertes Bild hat damit einen neuen Namen.
//   Nicht mehr benutzte Dateien werden aus dem Bucket gelöscht.
// - Der Secret-Key wird nur als Umgebungsvariable übergeben und nie in eine Datei geschrieben.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createClient } from '@supabase/supabase-js';

const BUCKET = 'team-images';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const replaceAll = args.includes('--ersetzen');
const srcDir = args.find((arg) => !arg.startsWith('--'));
if (!srcDir || !fs.existsSync(srcDir)) {
  console.error('Bitte den Ordner mit den Teambildern angeben, z. B.:\n  npm run catalog:team-images -- "C:\\...\\Teambilder"');
  process.exit(1);
}

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !secretKey) {
  console.error('EXPO_PUBLIC_SUPABASE_URL (aus .env) und SUPABASE_SECRET_KEY (Umgebungsvariable) müssen gesetzt sein.');
  process.exit(1);
}
const supabase = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

const { overrides } = JSON.parse(fs.readFileSync(path.join(root, 'scripts/catalog/team-images.json'), 'utf8'));

const slug = (name) =>
  name
    .toLocaleLowerCase('de-DE')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/&/g, ' und ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const { data: teams, error: teamsError } = await supabase.from('teams').select('id, name, image').order('name');
fail(teamsError, 'Teams lesen');

const available = new Set(
  fs.readdirSync(srcDir).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5))
);
for (const [team, file] of Object.entries(overrides)) {
  if (!teams.some((t) => t.name === team)) console.warn(`Warnung: Team "${team}" aus team-images.json gibt es nicht in der Datenbank.`);
  if (!available.has(file)) console.warn(`Warnung: Bild "${file}.webp" für "${team}" fehlt im Ordner.`);
}

// Neues Bild je Team bestimmen
const used = new Set();
const updates = [];
for (const team of teams) {
  const file = overrides[team.name] ?? slug(team.name);
  let image = team.image;
  if (available.has(file)) {
    const bytes = fs.readFileSync(path.join(srcDir, `${file}.webp`));
    const hash = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 10);
    image = `${file}-${hash}.webp`;
    used.add(file);
  } else if (replaceAll) {
    image = null;
  }
  if (image !== team.image) updates.push({ ...team, image });
}

// Fehlende Dateien hochladen
const stored = await listBucket();
let uploaded = 0;
for (const image of new Set(updates.map((t) => t.image).filter(Boolean))) {
  if (stored.has(image)) continue;
  const file = image.replace(/-[0-9a-f]{10}\.webp$/, '.webp');
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(image, fs.readFileSync(path.join(srcDir, file)), {
      contentType: 'image/webp',
      cacheControl: '31536000',
      upsert: true,
    });
  fail(error, `Hochladen ${image}`);
  uploaded++;
}

// Teams aktualisieren
for (const team of updates) {
  const { error } = await supabase.from('teams').update({ image: team.image }).eq('id', team.id);
  fail(error, `Team ${team.name}`);
}

// Nicht mehr benutzte Dateien löschen
const { data: after, error: afterError } = await supabase.from('teams').select('name, image').order('name');
fail(afterError, 'Teams lesen');
const referenced = new Set(after.map((t) => t.image).filter(Boolean));
const orphans = [...(await listBucket())].filter((name) => !referenced.has(name));
for (let i = 0; i < orphans.length; i += 100) {
  const { error } = await supabase.storage.from(BUCKET).remove(orphans.slice(i, i + 100));
  fail(error, 'Alte Bilder löschen');
}

const unused = [...available].filter((f) => !used.has(f)).sort();
const missing = after.filter((t) => !t.image).map((t) => t.name);
console.log(`Hochgeladen: ${uploaded}, Teams geändert: ${updates.length}, alte Dateien gelöscht: ${orphans.length}`);
console.log(`Teams mit Bild: ${after.length - missing.length} von ${after.length}`);
console.log(`\nBilder ohne passendes Team (${unused.length}):\n  ${unused.join('\n  ')}`);
console.log(`\nTeams mit Platzhalter-Icon (${missing.length}):\n  ${missing.join('\n  ')}`);

async function listBucket() {
  const names = new Set();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(BUCKET).list('', { limit: 1000, offset });
    fail(error, 'Bucket lesen');
    data.forEach((entry) => names.add(entry.name));
    if (data.length < 1000) return names;
  }
}

function fail(error, step) {
  if (!error) return;
  console.error(`Fehler bei ${step}: ${error.message}`);
  process.exit(1);
}
