import { supabase } from '@/lib/supabase';
import { formatScore } from '@/lib/statistics';
import type { Episode } from '@/lib/types';

// Jahresrückblick "Wrapped": jede Kategorie ist ein Post-it an der Ermittlerwand.

export type WrappedRating = {
  episodeId: number;
  overall: number | null;
  scariness: number | null;
  watchCount: number;
  firstSeen: string | null;
  lastSeen: string | null;
  favoriteCharacter: string | null;
  hatedCharacter: string | null;
};

export type WrappedNote = {
  key: string;
  /** Überschrift des Zettels */
  label: string;
  /** groß in Handschrift */
  value: string;
  lines: string[];
  /** zeigt das Teambild statt des Namens, sofern vorhanden */
  team?: string;
  /** Balken mit zwei Anteilen */
  split?: { left: number; right: number };
};

export type Wrapped = {
  year: number;
  /** false: zu wenige Sehdaten im Jahr, der Rückblick umfasst alle gesehenen Fälle */
  isYear: boolean;
  /** "2026" oder "Gesamt" */
  title: string;
  notes: WrappedNote[];
};

const PAGE_SIZE = 1000;
const EPISODE_MINUTES = 90;
/** Unter so vielen datierten Fällen lohnt kein Jahresrückblick. */
const MIN_YEAR_CASES = 3;

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

export async function fetchWrappedRatings(userId: string): Promise<WrappedRating[]> {
  const result: WrappedRating[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('ratings')
      .select('episode_id, overall, scariness, watch_count, first_seen, last_seen, favorite_character, hated_character')
      .eq('user_id', userId)
      .gt('watch_count', 0)
      .order('episode_id')
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      result.push({
        episodeId: row.episode_id as number,
        overall: row.overall === null ? null : Number(row.overall),
        scariness: row.scariness as number | null,
        watchCount: row.watch_count as number,
        firstSeen: row.first_seen as string | null,
        lastSeen: row.last_seen as string | null,
        favoriteCharacter: row.favorite_character as string | null,
        hatedCharacter: row.hated_character as string | null,
      });
    }
    if (!data || data.length < PAGE_SIZE) break;
  }
  return result;
}

/** Im Dezember das laufende Jahr, sonst das zuletzt abgeschlossene. */
export function wrappedYear(today: string) {
  const year = Number(today.slice(0, 4));
  return today.slice(5, 7) === '12' ? year : year - 1;
}

type Seen = { episode: Episode; rating: WrappedRating; dates: string[] };

/** Rückblick für das Jahr; null, wenn noch gar nichts gesehen wurde. */
export function buildWrapped(episodes: Episode[], ratings: WrappedRating[], year: number): Wrapped | null {
  const byId = new Map(episodes.map((episode) => [episode.id, episode]));
  const all: Seen[] = ratings.flatMap((rating) => {
    const episode = byId.get(rating.episodeId);
    if (!episode || rating.watchCount <= 0) return [];
    const dates = [...new Set([rating.firstSeen, rating.lastSeen])].filter((date): date is string => !!date);
    return [{ episode, rating, dates }];
  });
  const inYear = all
    .map((entry) => ({ ...entry, dates: entry.dates.filter((date) => date.startsWith(`${year}-`)) }))
    .filter((entry) => entry.dates.length > 0);

  const isYear = casesOf(inYear).length >= MIN_YEAR_CASES;
  const seen = isYear ? inYear : all;
  if (seen.length === 0) return null;

  // Von Wiederholungen ist nur das letzte Datum bekannt: im Jahr zählen die datierten Sichtungen.
  const viewings = seen.reduce((sum, { rating, dates }) => sum + (isYear ? dates.length : rating.watchCount), 0);

  const notes = [
    solvedNote(seen, viewings),
    bestNote(seen, isYear),
    worstNote(seen),
    teamNote(seen),
    cityNote(seen),
    ageNote(seen, year),
    scaryNote(seen),
    timeNote(seen),
    characterNote(seen),
    typeNote(seen, year),
  ].filter((note): note is WrappedNote => note !== null);

  return { year, isYear, title: isYear ? String(year) : 'Gesamt', notes };
}

/** Wie beim Dienstgrad: Doppelfolgen (a/b) sind ein Fall. */
function casesOf(seen: Seen[]): Seen[] {
  return [...new Map(seen.map((entry) => [entry.episode.episodeNumber, entry])).values()];
}

const count = (value: number, one: string, many: string) => `${value.toLocaleString('de-DE')} ${value === 1 ? one : many}`;
const caseCount = (value: number) => count(value, 'Fall', 'Fälle');
const mean = (values: number[]) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null);
const numbers = (values: (number | null)[]) => values.filter((v): v is number => v !== null);

/** Häufigster Eintrag; bei Gleichstand der mit dem höheren Zusatzwert, dann alphabetisch. */
function mostCommon(values: { name: string; bonus?: number | null }[]) {
  const groups = new Map<string, { count: number; bonus: number[] }>();
  for (const { name, bonus } of values) {
    const group = groups.get(name) ?? { count: 0, bonus: [] };
    group.count += 1;
    if (bonus != null) group.bonus.push(bonus);
    groups.set(name, group);
  }
  return (
    [...groups.entries()]
      .map(([name, group]) => ({ name, count: group.count, score: mean(group.bonus) }))
      .sort((a, b) => b.count - a.count || (b.score ?? 0) - (a.score ?? 0) || a.name.localeCompare(b.name, 'de'))[0] ?? null
  );
}

const teamsOf = ({ episode, rating }: Seen) => episode.teams.map((entry) => ({ name: entry.team, bonus: rating.overall }));
const citiesOf = ({ episode, rating }: Seen) =>
  [...new Set(episode.teams.map((entry) => entry.city).filter((city): city is string => !!city))].map((name) => ({
    name,
    bonus: rating.overall,
  }));

function solvedNote(seen: Seen[], viewings: number): WrappedNote {
  const hours = Math.round((viewings * EPISODE_MINUTES) / 60);
  return {
    key: 'solved',
    label: 'Gelöste Fälle',
    value: caseCount(casesOf(seen).length),
    lines: [`rund ${count(hours, 'Stunde', 'Stunden')} ermittelt`],
  };
}

/** Folge mit dem höchsten Wert; bei Gleichstand die zuletzt gesehene. */
function topBy(seen: Seen[], score: (entry: Seen) => number | null) {
  const last = (entry: Seen) => [...entry.dates].sort().at(-1) ?? '';
  return (
    seen
      .filter((entry) => score(entry) !== null)
      .sort(
        (a, b) =>
          score(b)! - score(a)! || last(b).localeCompare(last(a)) || a.episode.episodeNumber - b.episode.episodeNumber
      )[0] ?? null
  );
}

const teamLine = (episode: Episode) => episode.teams.map((entry) => entry.team).join(' / ');

function bestNote(seen: Seen[], isYear: boolean): WrappedNote | null {
  const best = topBy(seen, ({ rating }) => rating.overall);
  if (!best) return null;
  return {
    key: 'best',
    label: isYear ? 'Dein Fall des Jahres' : 'Dein bester Fall',
    value: best.episode.title,
    lines: [teamLine(best.episode), formatScore(best.rating.overall)].filter(Boolean),
  };
}

function worstNote(seen: Seen[]): WrappedNote | null {
  const best = topBy(seen, ({ rating }) => rating.overall);
  const worst = topBy(seen, ({ rating }) => (rating.overall === null ? null : -rating.overall));
  // alles gleich bewertet: dann gibt es keinen schlechtesten Fall
  if (!best || !worst || best.rating.overall === worst.rating.overall) return null;
  return {
    key: 'worst',
    label: 'Bitte nie wieder',
    value: worst.episode.title,
    lines: [teamLine(worst.episode), formatScore(worst.rating.overall)].filter(Boolean),
  };
}

function teamNote(seen: Seen[]): WrappedNote | null {
  const team = mostCommon(seen.flatMap(teamsOf));
  if (!team) return null;
  return {
    key: 'team',
    label: 'Dein Ermittlerteam',
    value: team.name,
    team: team.name,
    lines: [[`${caseCount(team.count)} zusammen`, team.score === null ? null : `Ø ${formatScore(team.score)}`].filter(Boolean).join(' · ')],
  };
}

function cityNote(seen: Seen[]): WrappedNote | null {
  const cities = seen.flatMap(citiesOf);
  const city = mostCommon(cities);
  if (!city) return null;
  const places = new Set(cities.map((entry) => entry.name)).size;
  return {
    key: 'city',
    label: 'Dein Tatort',
    value: city.name,
    lines: [`${caseCount(city.count)} vor Ort`, places > 1 ? `${places} Städte insgesamt` : 'und nirgendwo sonst'],
  };
}

/** Aktuelle Fälle (im Jahr des Rückblicks erstausgestrahlt) gegen ältere. */
function caseAges(seen: Seen[], year: number) {
  const aired = casesOf(seen).filter((entry) => entry.episode.airDate);
  const fresh = aired.filter((entry) => Number(entry.episode.airDate!.slice(0, 4)) >= year).length;
  return { aired, fresh, old: aired.length - fresh };
}

function ageNote(seen: Seen[], year: number): WrappedNote | null {
  const { aired, fresh, old } = caseAges(seen, year);
  if (aired.length === 0) return null;
  const oldest = aired.reduce((a, b) => (b.episode.airDate! < a.episode.airDate! ? b : a)).episode;
  return {
    key: 'age',
    label: 'Frische Spur oder Cold Case?',
    value: fresh > old ? 'Frische Spur' : fresh < old ? 'Cold Case' : 'Unentschieden',
    split: { left: fresh, right: old },
    lines: old > 0 ? [`Ältester: „${oldest.title}“ (${oldest.airDate!.slice(0, 4)})`] : ['Kein einziger alter Fall'],
  };
}

function scaryNote(seen: Seen[]): WrappedNote | null {
  const scary = topBy(seen, ({ rating }) => rating.scariness);
  // ein Stern heißt "gar nicht gruselig"
  if (!scary || scary.rating.scariness! < 2) return null;
  return {
    key: 'scary',
    label: 'Kissenfaktor',
    value: scary.episode.title,
    lines: ['Dein gruseligster Fall', `${scary.rating.scariness} von 5 Kissen`],
  };
}

function timeNote(seen: Seen[]): WrappedNote | null {
  const dates = seen.flatMap((entry) => entry.dates);
  if (dates.length < MIN_YEAR_CASES) return null;
  const month = mostCommon(dates.map((date) => ({ name: MONTHS[Number(date.slice(5, 7)) - 1] })))!;
  const weekday = mostCommon(
    dates.map((date) => {
      const [y, m, d] = date.split('-').map(Number);
      return { name: WEEKDAYS[new Date(y, m - 1, d).getDay()] };
    })
  )!;
  return {
    key: 'time',
    label: 'Tatzeit',
    value: month.name,
    lines: [`${caseCount(month.count)} in deinem stärksten Monat`, `Am liebsten am ${weekday.name}`],
  };
}

function characterNote(seen: Seen[]): WrappedNote | null {
  const pick = (key: 'favoriteCharacter' | 'hatedCharacter') =>
    mostCommon(
      seen.flatMap(({ rating }) => {
        // "Klaus Borowski, Kriminalhauptkommissar" → nur der Name
        const name = rating[key]?.split(',')[0].trim();
        return name ? [{ name, bonus: key === 'favoriteCharacter' ? rating.overall : null }] : [];
      })
    )?.name;
  const favorite = pick('favoriteCharacter');
  const hated = pick('hatedCharacter');
  if (!favorite && !hated) return null;
  return {
    key: 'character',
    label: 'Zeugenaussage',
    value: favorite ?? hated!,
    lines: favorite ? ['Deine Lieblingsfigur', ...(hated ? [`Hassfigur: ${hated}`] : [])] : ['Deine Hassfigur'],
  };
}

/** Titel zum Sehverhalten; der erste zutreffende gewinnt, auffälliges Verhalten steht oben. */
function typeNote(seen: Seen[], year: number): WrappedNote {
  const cases = casesOf(seen).length;
  const scores = numbers(seen.map(({ rating }) => rating.overall));
  const scary = numbers(seen.map(({ rating }) => rating.scariness));
  const average = mean(scores);
  const cities = seen.flatMap(citiesOf);
  const city = mostCommon(cities);
  const places = new Set(cities.map((entry) => entry.name)).size;
  const repeated = seen.filter(({ rating }) => rating.watchCount > 1).length;
  const { aired, fresh, old } = caseAges(seen, year);

  const note = (value: string, reason: string): WrappedNote => ({
    key: 'type',
    label: 'Dein Ermittlertyp',
    value,
    lines: [reason],
  });

  if (scores.length >= 3 && average! <= 2.7) return note('Strenge Kommissarin', `Im Schnitt nur ${formatScore(average)}`);
  if (scary.length >= 3 && mean(scary)! >= 3.5) return note('Nervenstarke Kommissarin', 'Dir kann es nicht gruselig genug sein');
  if (cases >= 5 && city && city.count / seen.length >= 0.5) return note('Lokalpatriotin', `Am liebsten ermittelst du in ${city.name}`);
  if (cases >= 5 && repeated / seen.length >= 0.3) return note('Wiederholungstäterin', `${caseCount(repeated)} mehrfach gesehen`);
  if (scores.length >= 3 && average! >= 4.2) return note('Gnädige Kommissarin', `Im Schnitt stolze ${formatScore(average)}`);
  if (aired.length >= 3 && fresh / aired.length >= 0.6) return note('Spürnase', 'Immer an der neuesten Spur');
  if (places >= 8) return note('Reisekommissarin', `In ${places} Städten ermittelt`);
  if (aired.length >= 3 && old / aired.length >= 0.8) return note('Cold-Case-Expertin', 'Alte Akten lassen dich nicht los');
  return note('Allrounderin', 'Du nimmst jeden Fall an');
}
