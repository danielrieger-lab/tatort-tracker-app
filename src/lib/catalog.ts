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

export async function fetchMyRatings(userId: string): Promise<Map<number, MyRating>> {
  const { data, error } = await supabase
    .from('ratings')
    .select('episode_id, overall, watch_count')
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
  return new Map(
    (data ?? []).map((row) => [
      row.episode_id as number,
      {
        episodeId: row.episode_id as number,
        overall: row.overall === null ? null : Number(row.overall),
        watchCount: row.watch_count as number,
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
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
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
export function sortEpisodes(episodes: Episode[]) {
  return [...episodes].sort(
    (a, b) => a.episodeNumber - b.episodeNumber || a.episodeSuffix.localeCompare(b.episodeSuffix)
  );
}
