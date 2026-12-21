import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/lib/supabase';
import type { CastMember, Episode, MyRating } from '@/lib/types';

const CACHE_KEY = 'catalog-cache-v1';
const PAGE_SIZE = 1000; // Supabase liefert standardmäßig höchstens 1000 Zeilen pro Abfrage

type EpisodeRow = {
  id: number;
  episode_number: number;
  episode_suffix: string;
  orf_exclusive: boolean;
  title: string;
  broadcaster: string | null;
  air_date: string | null;
  investigators: string | null;
  notes: string | null;
  wikipedia_title: string | null;
  episode_teams: { position: number; city: string | null; teams: { name: string } | null }[];
};

export async function fetchCatalog(): Promise<Episode[]> {
  const rows: EpisodeRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('episodes')
      .select(
        'id, episode_number, episode_suffix, orf_exclusive, title, broadcaster, air_date, investigators, notes, wikipedia_title, episode_teams(position, city, teams(name))'
      )
      .order('episode_number', { ascending: true })
      .order('episode_suffix', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as unknown as EpisodeRow[]));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return sortEpisodes(rows.map(toEpisode));
}

function toEpisode(row: EpisodeRow): Episode {
  return {
    id: row.id,
    episodeNumber: row.episode_number,
    episodeSuffix: row.episode_suffix,
    orfExclusive: row.orf_exclusive,
    title: row.title,
    broadcaster: row.broadcaster,
    airDate: row.air_date,
    investigators: row.investigators,
    notes: row.notes,
    wikipediaTitle: row.wikipedia_title,
    teams: row.episode_teams
      .filter((entry) => entry.teams)
      .map((entry) => ({ position: entry.position, city: entry.city, team: entry.teams!.name }))
      .sort((a, b) => a.position - b.position),
  };
}

export async function readCachedCatalog(): Promise<Episode[] | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    return raw ? sortEpisodes(JSON.parse(raw) as Episode[]) : null;
  } catch {
    return null;
  }
}

export async function writeCachedCatalog(episodes: Episode[]) {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(episodes));
  } catch {
    // Cache ist optional
  }
}

type MyRatingRow = {
  episode_id: number;
  overall: number | string | null;
  watch_count: number;
  first_seen: string | null;
  last_seen: string | null;
  created_at: string;
};

export async function fetchMyRatings(userId: string): Promise<Map<number, MyRating>> {
  const rows: MyRatingRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('ratings')
      .select('episode_id, overall, watch_count, first_seen, last_seen, created_at')
      .eq('user_id', userId)
      .order('episode_id')
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as MyRatingRow[]));
    if (!data || data.length < PAGE_SIZE) break;
  }
  // Gemeinsam importierte Zeilen haben denselben Zeitstempel; er sagt nichts über das Ansehen aus.
  const sameTimestamp = new Map<string, number>();
  for (const row of rows) sameTimestamp.set(row.created_at, (sameTimestamp.get(row.created_at) ?? 0) + 1);

  return new Map(
    rows.map((row) => [
      row.episode_id as number,
      {
        episodeId: row.episode_id as number,
        overall: row.overall === null ? null : Number(row.overall),
        watchCount: row.watch_count as number,
        solvedOn:
          row.last_seen ??
          row.first_seen ??
          (sameTimestamp.get(row.created_at) === 1 ? toLocalIso(new Date(row.created_at)) : null),
      },
    ])
  );
}

export async function fetchCast(episodeId: number): Promise<CastMember[]> {
  const { data, error } = await supabase
    .from('episode_cast')
    .select('position, actor, role')
    .eq('episode_id', episodeId)
    .order('position');
  if (error) throw new Error(error.message);
  return (data ?? []) as CastMember[];
}

// ---------------------------------------------------------------------------
// Anzeige und Suche
// ---------------------------------------------------------------------------

export function formatEpisodeNumber(episode: Pick<Episode, 'episodeNumber' | 'episodeSuffix'>) {
  return `${episode.episodeNumber}${episode.episodeSuffix}`;
}

/** "2026-12-13" → "13.12.2026" (ohne Zeitzonen-Umrechnung) */
export function formatDate(isoDate: string | null) {
  if (!isoDate) return null;
  const [year, month, day] = isoDate.split('-');
  return `${day}.${month}.${year}`;
}

export function todayIso() {
  return toLocalIso(new Date());
}

/** Datum in der Zeitzone des Geräts als "YYYY-MM-DD" */
function toLocalIso(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function teamSummary(episode: Episode) {
  return episode.teams.map((entry) => entry.team).join(' / ') || episode.investigators || '';
}

export function citySummary(episode: Episode) {
  return [...new Set(episode.teams.map((entry) => entry.city).filter(Boolean))].join(' / ');
}

export function wikipediaUrl(title: string) {
  return `https://de.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
}

const UMLAUTS: Record<string, string> = { ä: 'a', ö: 'o', ü: 'u', ß: 'ss', é: 'e', è: 'e', á: 'a', à: 'a', ç: 'c', ş: 's', ć: 'c', č: 'c' };

export function normalizeSearch(value: string) {
  return value
    .toLowerCase()
    .replace(/[äöüßéèáàçşćč]/g, (char) => UMLAUTS[char] ?? char)
    .replace(/\s+/g, ' ')
    .trim();
}

/** Text, in dem gesucht wird: Nummer, Titel, Jahr, Teams, Städte, Ermittler */
export function searchableText(episode: Episode) {
  return normalizeSearch(
    [
      formatEpisodeNumber(episode),
      episode.title,
      episode.airDate?.slice(0, 4) ?? '',
      episode.investigators ?? '',
      ...episode.teams.flatMap((entry) => [entry.team, entry.city ?? '']),
    ].join(' ')
  );
}

/** Folge 1 oben, neueste unten; ORF-Folgen wie "168a" direkt nach 168. */
/** Der wievielte Fall des Teams die Folge ist (nach Erstausstrahlung, ab 1). */
export function teamCaseNumber(episodes: Episode[], episode: Episode, team: string) {
  const isEarlier = (other: Episode) => {
    const a = other.airDate ?? '9999';
    const b = episode.airDate ?? '9999';
    if (a !== b) return a < b;
    if (other.episodeNumber !== episode.episodeNumber) return other.episodeNumber < episode.episodeNumber;
    return other.episodeSuffix < episode.episodeSuffix;
  };
  return episodes.filter((other) => other.teams.some((entry) => entry.team === team) && isEarlier(other)).length + 1;
}

export function sortEpisodes(episodes: Episode[]) {
  return [...episodes].sort(
    (a, b) => a.episodeNumber - b.episodeNumber || a.episodeSuffix.localeCompare(b.episodeSuffix)
  );
}
