// Vergleicht einen neu gebauten Katalog mit dem bisherigen, bevor er automatisch importiert wird.
// Bricht ab (Exit-Code 1), wenn der neue Katalog verdächtig aussieht – etwa weil eine
// Wikipedia-Seite gerade kaputt oder unvollständig ist.
//
//   node scripts/catalog/check-catalog.mjs <alt.json> <neu.json>
//
// Unter GitHub Actions wird "changed=true|false" nach $GITHUB_OUTPUT geschrieben
// und eine Zusammenfassung nach $GITHUB_STEP_SUMMARY.
import fs from 'node:fs';

const [oldFile, newFile] = process.argv.slice(2);
if (!oldFile || !newFile) {
  console.error('Aufruf: node scripts/catalog/check-catalog.mjs <alt.json> <neu.json>');
  process.exit(1);
}
const before = JSON.parse(fs.readFileSync(oldFile, 'utf8'));
const after = JSON.parse(fs.readFileSync(newFile, 'utf8'));

const key = (episode) => `${episode.episode_number}${episode.episode_suffix}`;
const oldEpisodes = new Map(before.episodes.map((e) => [key(e), e]));
const newEpisodes = new Map(after.episodes.map((e) => [key(e), e]));
const castCount = (catalog) => catalog.episodes.reduce((sum, e) => sum + e.cast.length, 0);

const problems = [];
const missing = [...oldEpisodes.keys()].filter((k) => !newEpisodes.has(k));
if (missing.length) problems.push(`${missing.length} bisherige Folgen fehlen: ${missing.slice(0, 10).join(', ')}`);
const untitled = after.episodes.filter((e) => !e.title?.trim()).map(key);
if (untitled.length) problems.push(`Folgen ohne Titel: ${untitled.slice(0, 10).join(', ')}`);
const withoutTeam = after.episodes.filter((e) => e.teams.length === 0).length;
const withoutTeamBefore = before.episodes.filter((e) => e.teams.length === 0).length;
if (withoutTeam > withoutTeamBefore + 5) problems.push(`Folgen ohne Team: ${withoutTeamBefore} → ${withoutTeam}`);
if (after.teams.length < before.teams.length * 0.9) problems.push(`Teams: ${before.teams.length} → ${after.teams.length}`);
if (castCount(after) < castCount(before) * 0.9) problems.push(`Besetzungseinträge: ${castCount(before)} → ${castCount(after)}`);

// Änderungen (ohne Zeitstempel des Builds)
const added = after.episodes.filter((e) => !oldEpisodes.has(key(e)));
const changed = after.episodes.filter((e) => {
  const old = oldEpisodes.get(key(e));
  return old && JSON.stringify(old) !== JSON.stringify(e);
});
const oldTeams = new Set(before.teams.map((t) => t.name));
const newTeams = new Set(after.teams.map((t) => t.name));
const teamsAdded = [...newTeams].filter((t) => !oldTeams.has(t));
const teamsRemoved = [...oldTeams].filter((t) => !newTeams.has(t));
const teamsChanged = JSON.stringify(before.teams) !== JSON.stringify(after.teams);
const hasChanges = added.length > 0 || changed.length > 0 || teamsChanged;

const lines = [
  `Folgen: ${before.episodes.length} → ${after.episodes.length}`,
  `Neue Folgen: ${added.length}`,
  ...added.map((e) => `- ${key(e)} ${e.title} (${e.air_date ?? 'ohne Datum'}, ${e.teams.map((t) => t.team).join(' / ') || 'ohne Team'})`),
  `Geänderte Folgen: ${changed.length}`,
  ...changed.slice(0, 30).map((e) => `- ${key(e)} ${e.title}`),
  ...(changed.length > 30 ? [`- … und ${changed.length - 30} weitere`] : []),
  `Neue Teams: ${teamsAdded.length ? teamsAdded.join(', ') : '–'}`,
  `Entfernte Teams: ${teamsRemoved.length ? teamsRemoved.join(', ') : '–'}`,
  problems.length ? `PROBLEME:\n${problems.map((p) => `- ${p}`).join('\n')}` : 'Prüfung bestanden.',
];
console.log(lines.join('\n'));

if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Katalog-Prüfung\n\n${lines.join('\n')}\n`);
}
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `changed=${hasChanges && problems.length === 0}\n`);
}
process.exit(problems.length ? 1 : 0);
