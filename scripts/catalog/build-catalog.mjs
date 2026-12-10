// Baut den bereinigten Tatort-Katalog aus der deutschsprachigen Wikipedia.
//
//   node scripts/catalog/build-catalog.mjs            (nutzt den Cache in .cache/wikipedia)
//   node scripts/catalog/build-catalog.mjs --refresh  (lädt alles neu)
//
// Ergebnis: supabase/seed/catalog.json und ein Prüfbericht auf der Konsole.
// Quelle: Wikipedia, Lizenz CC BY-SA 4.0 – in der App muss ein Quellenhinweis stehen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  cleanText,
  createWikiClient,
  extractLinks,
  parseGermanDate,
  parseTables,
  stripComments,
  stripRefs,
} from './wiki.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CACHE_DIR = path.join(ROOT, '.cache', 'wikipedia');
const OUTPUT = path.join(ROOT, 'supabase', 'seed', 'catalog.json');
const OVERRIDES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'overrides.json');

const LIST_PAGE = 'Liste der Tatort-Folgen';
const TEAM_PAGE = 'Liste der Tatort-Ermittler';

if (process.argv.includes('--refresh')) {
  fs.rmSync(CACHE_DIR, { recursive: true, force: true });
}

const wiki = createWikiClient(CACHE_DIR);
const overrides = JSON.parse(fs.readFileSync(OVERRIDES, 'utf8'));

console.log('1/5 Listen laden …');
const lists = await wiki.fetchPages([LIST_PAGE, TEAM_PAGE], 'lists');
const listRaw = stripComments(lists[LIST_PAGE].content);
const teamRaw = stripComments(lists[TEAM_PAGE].content);

console.log('2/5 Tabellen auswerten …');
const teams = parseTeams(teamRaw);
const episodes = parseEpisodes(listRaw);

console.log('3/5 Weiterleitungen auflösen …');
const allLinks = [
  ...teams.flatMap((team) => [...team.roleLinks, ...team.actorLinks]),
  ...episodes.flatMap((episode) => episode.investigatorLinks),
];
const redirects = await wiki.resolveRedirects(allLinks, 'redirects');
const resolve = (title) => redirects[title] ?? title;

assignTeamsAndCities(episodes, teams, resolve);
const unmatchedLineups = splitLineups(episodes, teams);

console.log('4/5 Besetzungen laden …');
const pages = await wiki.fetchPages(
  episodes.map((episode) => episode.wikipediaTitle).filter(Boolean),
  'episode-pages'
);
for (const episode of episodes) {
  const page = episode.wikipediaTitle ? pages[episode.wikipediaTitle] : null;
  episode.cast = page ? extractCast(page.content) : [];
  if (page) episode.wikipediaTitle = page.title;
}

console.log('5/5 Katalog schreiben …');
writeCatalog();
printReport();

// ---------------------------------------------------------------------------

function parseTeams(raw) {
  const [table] = parseTables(raw);
  const result = [];
  for (const row of table) {
    if (row.length < 7) continue;
    const [period, roles, actors, , region, , broadcaster] = row;
    const roleLinks = extractLinks(roles);
    const years = [...cleanText(period).matchAll(/\d{4}/g)].map((match) => Number(match[0]));
    const isRange = /\d{4}\s*[–-]\s*\d{4}/.test(cleanText(period)) || /^\d{4}$/.test(cleanText(period));
    result.push({
      article: roleLinks[0] ?? null,
      roleLinks,
      actorLinks: extractLinks(actors),
      name: buildTeamName(roleLinks[0], roles),
      regionParts: parseRegion(region),
      broadcaster: cleanText(broadcaster).split('\n')[0].replace(/,$/, '') || null,
      from: years[0] ?? 0,
      to: isRange ? years[years.length - 1] : 9999,
    });
  }

  // Manuelle Korrekturen aus overrides.json
  for (const team of result) {
    const fix = overrides.teams?.[team.name];
    if (!fix) continue;
    if (fix.region) team.regionParts = [{ city: fix.region, rule: { type: 'default' } }];
    if (fix.name) team.name = fix.name;
  }

  // Namen eindeutig machen (z. B. zwei Einzelermittler gleichen Namens)
  const seen = new Map();
  for (const team of result) seen.set(team.name, (seen.get(team.name) ?? 0) + 1);
  for (const team of result) {
    if (seen.get(team.name) > 1) team.name = `${team.name} (${team.regionParts[0]?.city ?? team.from})`;
  }
  return result;
}

function buildTeamName(article, rolesCell) {
  if (article && /( und |, )/.test(article) && !/^Tatort/.test(article)) return article;
  const surnames = cleanText(rolesCell)
    .replace(/\([^)]*\)/g, '')
    .split(/\n|,/)
    .map((name) => name.trim().split(/\s+/).pop())
    .filter(Boolean);
  const unique = [...new Set(surnames)];
  if (unique.length <= 1) return unique[0] ?? article ?? 'Unbekannt';
  return `${unique.slice(0, -1).join(', ')} und ${unique[unique.length - 1]}`;
}

/** "[[Hannover]] (außer Filme 26–31),<br />[[Göttingen]] (Filme 26–31)" → Regeln je Stadt */
function parseRegion(cell) {
  return stripRefs(cell)
    .split(/<br\s*\/?>/i)
    .map((part) => {
      // "Köln, Zollfahndung" → "Köln"
      const city = cleanText(part.replace(/\([^)]*\)/g, '')).split(',')[0].trim();
      const qualifier = (part.match(/\(([^)]*)\)/) ?? [])[1] ?? '';
      return { city, rule: parseRule(qualifier) };
    })
    .filter((part) => part.city);
}

function parseRule(qualifier) {
  const text = qualifier.toLowerCase();
  if (!text || text.startsWith('außer')) return { type: 'default' };
  const from = text.match(/ab (?:film|fall) (\d+)/);
  if (from) return { type: 'from', value: Number(from[1]) };
  const until = text.match(/bis (?:film|fall) (\d+)/);
  if (until) return { type: 'until', value: Number(until[1]) };
  const range = text.match(/(?:film|filme|fall|fälle) (\d+)\s*[–-]\s*(\d+)/);
  if (range) return { type: 'range', from: Number(range[1]), to: Number(range[2]) };
  const list = text.match(/(?:film|filme|fall|fälle) ([\d,\s]+)/);
  if (list) return { type: 'list', values: list[1].split(',').map((v) => Number(v.trim())).filter(Boolean) };
  return { type: 'default' };
}

function cityForCase(team, caseNumber) {
  const parts = team.regionParts;
  if (parts.length === 0) return null;
  if (caseNumber != null) {
    for (const { city, rule } of parts) {
      if (rule.type === 'from' && caseNumber >= rule.value) return city;
      if (rule.type === 'until' && caseNumber <= rule.value) return city;
      if (rule.type === 'range' && caseNumber >= rule.from && caseNumber <= rule.to) return city;
      if (rule.type === 'list' && rule.values.includes(caseNumber)) return city;
    }
  }
  return (parts.find((part) => part.rule.type === 'default') ?? parts[0]).city;
}

function parseEpisodes(raw) {
  const [aired, planned, orf] = parseTables(raw);
  const result = [];
  const sources = [
    [aired, false],
    [planned, false],
    [orf, true],
  ];
  for (const [table, orfExclusive] of sources) {
    for (const row of table ?? []) {
      if (row.length < 5) continue;
      const [numberCell, titleCell, broadcasterCell, dateCell, investigatorCell, caseCell, , , notesCell] = row;
      const number = cleanText(numberCell).match(/^(\d+)([a-z]?)$/);
      if (!number) continue;

      const mainTitle = titleCell.split(/<br\s*\/?>/i)[0];
      // Gemeinsame Folgen: "[[Team A]] /<br />[[Team B]]" – der Umbruch gehört zur Aufzählung
      const mainInvestigators = investigatorCell.replace(/\/\s*<br\s*\/?>\s*/gi, '/ ').split(/<br\s*\/?>/i)[0];
      // Gastauftritte zählen nicht als ermittelndes Team
      const withoutGuests = mainInvestigators.replace(/\([^()]*Gast[^()]*\)/gi, '');
      // Bei gemeinsamen Folgen steht je Team eine Fallnummer, z. B. "23 / 21"
      const caseNumbers = [...cleanText(caseCell ?? '').matchAll(/\d+/g)].map((match) => Number(match[0]));

      result.push({
        episodeNumber: Number(number[1]),
        episodeSuffix: number[2],
        orfExclusive,
        title: cleanText(mainTitle).replace(/\s+…$/, ' …'),
        wikipediaTitle: extractLinks(mainTitle)[0] ?? null,
        broadcaster: cleanText(broadcasterCell).split('\n')[0] || null,
        airDate: parseGermanDate(dateCell),
        investigators: cleanText(mainInvestigators),
        investigatorLinks: extractLinks(withoutGuests),
        caseNumbers,
        notes: cleanText(notesCell ?? '') || null,
      });
    }
  }
  return result;
}

function assignTeamsAndCities(episodeList, teamList, resolveTitle) {
  const byRoleLink = new Map();
  const byActorLink = new Map();
  for (const team of teamList) {
    for (const link of team.roleLinks) push(byRoleLink, resolveTitle(link), team);
    for (const link of team.actorLinks) push(byActorLink, resolveTitle(link), team);
  }
  const teamByName = new Map(teamList.map((team) => [team.name, team]));

  for (const episode of episodeList) {
    const key = `${episode.episodeNumber}${episode.episodeSuffix}`;
    const override = overrides.episodes[key] ?? overrides.investigators[episode.investigators];
    const year = Number(episode.airDate?.slice(0, 4)) || null;
    let teams = [];
    episode.ambiguousLinks = [];

    if (override?.teams || override?.team) {
      teams = (override.teams ?? [override.team]).map((name) => {
        const team = teamByName.get(name);
        if (!team) throw new Error(`Override verweist auf unbekanntes Team "${name}" (Folge ${key})`);
        return team;
      });
    } else {
      // Jeder Link steht für ein Team; ein Link kann zu mehreren Teams passen
      // (z. B. Ballauf in Düsseldorf und Köln) – dann entscheidet das Ausstrahlungsjahr.
      for (const link of episode.investigatorLinks.map(resolveTitle)) {
        let candidates = byRoleLink.get(link) ?? byActorLink.get(link) ?? [];
        if (candidates.length > 1 && year) {
          const inPeriod = candidates.filter((candidate) => year >= candidate.from && year <= candidate.to);
          if (inPeriod.length > 0) candidates = inPeriod;
        }
        if (candidates.length > 1) episode.ambiguousLinks.push(`${link} → ${candidates.map((c) => c.name).join(' | ')}`);
        if (candidates[0]) teams.push(candidates[0]);
      }
      teams = unique(teams);
    }

    episode.teams = teams.map((team, index) => {
      const caseNumber = episode.caseNumbers.length === teams.length ? episode.caseNumbers[index] : episode.caseNumbers[0];
      return {
        team: team.name,
        city: (index === 0 ? override?.city : null) ?? cityForCase(team, caseNumber ?? null),
      };
    });
  }
}

// Zusammengefasste Teams nach Besetzung aufteilen (overrides.lineups).
// Die Stadt bleibt je Folge erhalten; neue Teams übernehmen Sender und Artikel des Ursprungsteams.
function normalizeInvestigators(text) {
  return text
    .replace(/\([^)]*\)/g, '')
    .replace(/^\s*\|/, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('de-DE')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitLineups(episodeList, teamList) {
  const unmatched = [];
  const config = overrides.lineups ?? {};
  const teamByName = new Map(teamList.map((team) => [team.name, team]));

  for (const [baseName, lineups] of Object.entries(config)) {
    const base = teamByName.get(baseName);
    if (!base) throw new Error(`overrides.lineups: unbekanntes Team "${baseName}"`);
    const patternToLineup = new Map();
    for (const [lineup, patterns] of Object.entries(lineups)) {
      if (lineup !== baseName && !teamByName.has(lineup)) {
        const clone = { ...base, name: lineup, lineupOf: baseName };
        teamList.push(clone);
        teamByName.set(lineup, clone);
      } else if (lineup !== baseName) {
        throw new Error(`overrides.lineups: Teamname "${lineup}" gibt es schon`);
      }
      for (const pattern of patterns) patternToLineup.set(normalizeInvestigators(pattern), lineup);
    }

    for (const episode of episodeList) {
      for (const entry of episode.teams) {
        if (entry.team !== baseName) continue;
        const parts = String(episode.investigators ?? '').split(' / ').map(normalizeInvestigators);
        const lineup = parts.map((part) => patternToLineup.get(part)).find(Boolean);
        if (lineup) entry.team = lineup;
        else unmatched.push(`${episode.episodeNumber}${episode.episodeSuffix} ${baseName}: ${episode.investigators}`);
      }
    }
  }
  return unmatched;
}

function extractCast(raw) {
  const lines = stripComments(raw).split(/\r?\n/);
  const start = lines.findIndex((line) => /^\s*\|\s*Besetzung\s*=/.test(line));
  if (start < 0) return [];
  const cast = [];
  const first = lines[start].replace(/^\s*\|\s*Besetzung\s*=\s*/, '');
  const body = [first, ...lines.slice(start + 1)];
  for (let i = 0; i < body.length; i += 1) {
    const line = body[i].trim();
    if (i > 0 && (/^\|\s*[\wÄÖÜäöüß -]+=/.test(line) || /^\}\}/.test(line))) break;
    if (!line.startsWith('*')) continue;
    const match = cleanText(line.replace(/^\*+/, '')).match(/^(.*?):\s*(.+)$/);
    if (!match) continue;
    const actor = match[1].trim();
    const role = match[2].trim();
    if (actor && role) cast.push({ actor, role });
  }
  return cast;
}

function writeCatalog() {
  const usedTeams = new Set(episodes.flatMap((episode) => episode.teams.map((entry) => entry.team)));
  const catalog = {
    generatedAt: new Date().toISOString(),
    source: {
      license: 'CC BY-SA 4.0',
      attribution: 'Daten aus der deutschsprachigen Wikipedia (Liste der Tatort-Folgen, Liste der Tatort-Ermittler und Folgenartikel)',
      lists: {
        [LIST_PAGE]: lists[LIST_PAGE].timestamp,
        [TEAM_PAGE]: lists[TEAM_PAGE].timestamp,
      },
    },
    teams: teams
      .filter((team) => usedTeams.has(team.name))
      .map((team) => ({
        name: team.name,
        region: team.lineupOf
          ? unique(episodes.flatMap((e) => e.teams.filter((t) => t.team === team.name).map((t) => t.city)).filter(Boolean)).join(' / ') || null
          : team.regionParts.map((part) => part.city).join(' / ') || null,
        broadcaster: team.broadcaster,
        wikipedia_title: team.article,
      })),
    episodes: episodes
      .sort((a, b) => a.episodeNumber - b.episodeNumber || a.episodeSuffix.localeCompare(b.episodeSuffix))
      .map((episode) => ({
        episode_number: episode.episodeNumber,
        episode_suffix: episode.episodeSuffix,
        orf_exclusive: episode.orfExclusive,
        title: episode.title,
        broadcaster: episode.broadcaster,
        air_date: episode.airDate,
        investigators: episode.investigators,
        teams: episode.teams,
        notes: episode.notes,
        wikipedia_title: episode.wikipediaTitle,
        cast: episode.cast,
      })),
  };
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, `${JSON.stringify(catalog, null, 1)}\n`);
  console.log(`   → ${path.relative(ROOT, OUTPUT)}: ${catalog.episodes.length} Folgen, ${catalog.teams.length} Teams`);
}

function printReport() {
  const keys = episodes.map((e) => `${e.episodeNumber}${e.episodeSuffix}`);
  const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);
  const noTeam = episodes.filter((e) => e.teams.length === 0);
  const ambiguous = episodes.filter((e) => e.ambiguousLinks.length > 0);
  const shared = episodes.filter((e) => e.teams.length > 1);
  const teamList = (e) => e.teams.map((entry) => `${entry.team} (${entry.city})`).join(' + ');
  const section = (label, items, format) => {
    console.log(`\n${label}: ${items.length}`);
    for (const item of items.slice(0, 60)) console.log(`   ${format(item)}`);
    if (items.length > 60) console.log(`   … und ${items.length - 60} weitere`);
  };

  console.log('\n===== Prüfbericht =====');
  section('Doppelte Folgennummern', duplicates, (key) => key);
  section('Ohne Datum', episodes.filter((e) => !e.airDate), (e) => `${e.episodeNumber}${e.episodeSuffix} ${e.title}`);
  section('Ohne Team', groupBy(noTeam, (e) => e.investigators), ([name, list]) => `${list.length}× "${name}" (z. B. ${list[0].episodeNumber}${list[0].episodeSuffix})`);
  section('Gemeinsame Folgen (mehrere Teams)', shared, (e) => `${e.episodeNumber} "${e.investigators}" → ${teamList(e)}`);
  section('Mehrdeutiger Link (erstes Team gewählt)', ambiguous, (e) => `${e.episodeNumber} ${e.ambiguousLinks.join('; ')}`);
  section('Ohne Stadt', episodes.filter((e) => e.teams.some((entry) => !entry.city)), (e) => `${e.episodeNumber}${e.episodeSuffix} ${e.investigators}`);
  section('Ohne Besetzung', episodes.filter((e) => e.cast.length === 0), (e) => `${e.episodeNumber}${e.episodeSuffix} ${e.title}`);
  section('Besetzung nicht zugeordnet (bleibt beim Ursprungsteam)', unmatchedLineups, (line) => line);
  const lineupTeams = teams.filter((team) => team.lineupOf);
  const countOf = (name) => episodes.filter((e) => e.teams.some((entry) => entry.team === name)).length;
  section('Aufgeteilte Besetzungen', lineupTeams, (team) => `${team.name} (${countOf(team.name)} Folgen) ← ${team.lineupOf}`);

  const cityEntries = episodes.flatMap((e) => e.teams.filter((entry) => entry.city));
  const cities = groupBy(cityEntries, (entry) => entry.city).sort((a, b) => b[1].length - a[1].length);
  console.log(`\nStädte (${cities.length}): ${cities.map(([city, list]) => `${city} ${list.length}`).join(' | ')}`);
}

function push(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  if (!map.get(key).includes(value)) map.get(key).push(value);
}

function unique(items) {
  return [...new Set(items)];
}

function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) push(groups, keyOf(item), item);
  return [...groups.entries()];
}
