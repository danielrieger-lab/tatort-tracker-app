// Übernimmt die Teambilder der PWA und erzeugt die Zuordnung Team -> Bild.
//
//   npm run catalog:team-images -- "C:\Pfad\zur\PWA\assets\teams"
//
// - Dateiname = Teamname in Kleinbuchstaben, ohne Akzente, Leerzeichen als "-"
//   (wie in der PWA), z. B. "Thiel und Boerne" -> thiel-und-boerne.webp.
// - Abweichungen stehen in scripts/catalog/team-images.json.
// - Kopiert nur benutzte Bilder nach assets/images/teams (alte werden entfernt)
//   und schreibt src/lib/team-images.ts. Danach einen Bericht auf der Konsole.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const srcDir = process.argv[2];
if (!srcDir || !fs.existsSync(srcDir)) {
  console.error('Bitte den Ordner mit den Teambildern angeben, z. B.:\n  npm run catalog:team-images -- "C:\...\assets\teams"');
  process.exit(1);
}

const catalog = JSON.parse(fs.readFileSync(path.join(root, 'supabase/seed/catalog.json'), 'utf8'));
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

const available = new Set(
  fs.readdirSync(srcDir).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5))
);

for (const [team, file] of Object.entries(overrides)) {
  if (!catalog.teams.some((t) => t.name === team)) console.warn(`Warnung: Team "${team}" aus team-images.json gibt es nicht im Katalog.`);
  if (!available.has(file)) console.warn(`Warnung: Bild "${file}.webp" für "${team}" fehlt im Ordner.`);
}

const mapped = [];
const missing = [];
for (const { name } of catalog.teams) {
  const file = overrides[name] ?? slug(name);
  if (available.has(file)) mapped.push([name, file]);
  else missing.push(name);
}
const used = new Set(mapped.map(([, file]) => file));

const outDir = path.join(root, 'assets/images/teams');
fs.mkdirSync(outDir, { recursive: true });
for (const f of fs.readdirSync(outDir)) {
  if (!used.has(f.replace(/\.webp$/, ''))) fs.rmSync(path.join(outDir, f));
}
for (const file of used) fs.copyFileSync(path.join(srcDir, `${file}.webp`), path.join(outDir, `${file}.webp`));

mapped.sort(([a], [b]) => a.localeCompare(b, 'de'));
const lines = mapped.map(([name, file]) => `  ${JSON.stringify(name)}: require('@/assets/images/teams/${file}.webp'),`);
fs.writeFileSync(
  path.join(root, 'src/lib/team-images.ts'),
  `// Erzeugt von scripts/catalog/team-images.mjs – nicht von Hand ändern.
// Teambilder aus der PWA; bei mehreren Besetzungen das Bild der jüngsten.
const TEAM_IMAGES: Record<string, number> = {
${lines.join('\n')}
};

export function teamImage(team: string): number | null {
  return TEAM_IMAGES[team] ?? null;
}
`
);

const unused = [...available].filter((f) => !used.has(f)).sort();
console.log(`Teams mit Bild: ${mapped.length} von ${catalog.teams.length}`);
console.log(`\nNicht verwendete Bilder (${unused.length}):\n  ${unused.join('\n  ')}`);
console.log(`\nTeams mit Platzhalter-Icon (${missing.length}):\n  ${missing.join('\n  ')}`);
