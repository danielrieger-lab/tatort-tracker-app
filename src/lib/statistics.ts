import { supabase } from '@/lib/supabase';
import type { Episode } from '@/lib/types';

export type StatRating = {
  episodeId: number;
  overall: number | null;
  caseQuality: number | null;
  teamRating: number | null;
  direction: number | null;
  suspense: number | null;
  scariness: number | null;
  watchCount: number;
};

export async function fetchStatRatings(userId: string): Promise<StatRating[]> {
  const { data, error } = await supabase
    .from('ratings')
    .select('episode_id, overall, case_quality, team_rating, direction, suspense, scariness, watch_count')
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    episodeId: row.episode_id as number,
    overall: row.overall === null ? null : Number(row.overall),
    caseQuality: row.case_quality as number | null,
    teamRating: row.team_rating as number | null,
    direction: row.direction as number | null,
    suspense: row.suspense as number | null,
    scariness: row.scariness as number | null,
    watchCount: row.watch_count as number,
  }));
}

export const RANKINGS = {
  best: { title: 'Beste Fälle', empty: 'Noch keine Fälle mit Gesamtwertung.' },
  worst: { title: 'Schlechteste Fälle', empty: 'Noch keine Fälle mit Gesamtwertung.' },
  teams: { title: 'Beste Teams', empty: 'Noch keine bewerteten Teams.' },
  worstTeams: { title: 'Schlechteste Teams', empty: 'Noch keine bewerteten Teams.' },
  cities: { title: 'Beste Städte', empty: 'Noch keine bewerteten Städte.' },
  worstCities: { title: 'Schlechteste Städte', empty: 'Noch keine bewerteten Städte.' },
  scary: { title: 'Gruseligste Fälle', empty: 'Noch keine Gruselig-Bewertungen.' },
} as const;

export type RankingKey = keyof typeof RANKINGS;

export type RankingEntry = {
  key: string;
  title: string;
  detail: string | null;
  score: number;
  episodeId?: number;
  /** gesetzt bei Team-Ranglisten, für das Teambild */
  team?: string;
};

const TOP = 5; // wie in der PWA (Version 2)

const mean = (values: number[]) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null);

/** Dienstgrade der PWA nach Anteil bewerteter Fälle (in Prozent). */
const RANKS: [number, string, string][] = [
  [90, 'LPD', 'Leitende Polizeidirektorin'],
  [80, 'PD', 'Polizeidirektorin'],
  [70, 'POR', 'Polizeioberrätin'],
  [60, 'PR', 'Polizeirätin'],
  [50, 'EPHK', 'Erste Polizeihauptkommissarin'],
  [40, 'PHK', 'Polizeihauptkommissarin'],
  [30, 'POK', 'Polizeioberkommissarin'],
  [25, 'PK', 'Polizeikommissarin'],
  [20, 'PKA', 'Polizeikommissaranwärterin'],
  [15, 'PHM', 'Polizeihauptmeisterin'],
  [10, 'POM', 'Polizeiobermeisterin'],
  [5, 'PM', 'Polizeimeisterin'],
  [0, 'PMA', 'Polizeimeisteranwärterin'],
];

export function rankFor(percent: number) {
  // wie angezeigt runden: 19,96 % wird als "20,0 %" gezeigt und zählt dann auch als 20 %
  const shown = Math.round(percent * 10) / 10;
  const [, short, title] = RANKS.find(([threshold]) => shown >= threshold) ?? RANKS[RANKS.length - 1];
  return { short, title };
}

/**
 * Fortschritt für den Dienstgrad: gesehene Fälle im Verhältnis zu allen bereits ausgestrahlten.
 * - "gesehen" heißt: gesehen-Zähler mindestens 1 (Sterne allein sind nicht nötig)
 * - Fall = Folgennummer: ORF-Doppelfolgen (a/b) zählen wie in der PWA als ein Fall,
 *   gesehen ist er, sobald einer der beiden Teile gesehen ist
 * - noch nicht ausgestrahlte Folgen zählen weder oben noch unten mit
 */
export function seenSummary(
  episodes: Pick<Episode, 'id' | 'episodeNumber' | 'airDate'>[],
  seen: Pick<StatRating, 'episodeId' | 'watchCount'>[],
  today: string
) {
  const caseOf = new Map<number, number>();
  for (const episode of episodes) {
    if (!episode.airDate || episode.airDate <= today) caseOf.set(episode.id, episode.episodeNumber);
  }
  const total = new Set(caseOf.values()).size;
  const seenCases = new Set<number>();
  for (const rating of seen) {
    const caseNumber = caseOf.get(rating.episodeId);
    if (caseNumber !== undefined && rating.watchCount > 0) seenCases.add(caseNumber);
  }
  const rated = seenCases.size;
  const percent = total ? (rated / total) * 100 : 0;
  return { rated, total, percent, rank: rankFor(percent) };
}

/** Prozent wie angezeigt (eine Nachkommastelle), damit Anzeige und Dienstgrad nie auseinanderlaufen. */
export function formatPercent(percent: number) {
  return `${percent.toFixed(1).replace('.', ',')} %`;
}

export const CATEGORY_LABELS = [
  ['caseQuality', 'Fallqualität'],
  ['teamRating', 'Team'],
  ['direction', 'Inszenierung'],
  ['suspense', 'Spannung'],
  ['scariness', 'Gruselig'],
] as const;

/** Durchschnitt je Kategorie über alle vergebenen Werte. */
export function categoryAverages(ratings: StatRating[]): RankingEntry[] {
  return CATEGORY_LABELS.flatMap(([key, label]) => {
    const value = mean(ratings.map((rating) => rating[key]).filter((v): v is number => v != null));
    return value == null ? [] : [{ key, title: label, detail: null, score: value }];
  });
}

export function averageOverall(ratings: StatRating[]) {
  return mean(ratings.map((rating) => rating.overall).filter((v): v is number => v != null));
}

export function buildRanking(key: RankingKey, episodes: Episode[], ratings: StatRating[]): RankingEntry[] {
  const byEpisode = new Map(ratings.map((rating) => [rating.episodeId, rating]));
  const worstFirst = key === 'worst' || key === 'worstTeams' || key === 'worstCities';
  const sortEntries = (entries: (RankingEntry & { tie: number | string })[]) =>
    entries
      .sort((a, b) => {
        const diff = worstFirst ? a.score - b.score : b.score - a.score;
        if (diff !== 0) return diff;
        return typeof a.tie === 'number' && typeof b.tie === 'number'
          ? a.tie - b.tie
          : String(a.tie).localeCompare(String(b.tie), 'de');
      })
      .slice(0, TOP)
      .map(({ tie: _tie, ...entry }) => entry);

  if (key === 'best' || key === 'worst' || key === 'scary') {
    return sortEntries(
      episodes.flatMap((episode) => {
        const rating = byEpisode.get(episode.id);
        const score = key === 'scary' ? rating?.scariness : rating?.overall;
        if (score == null) return [];
        return [
          {
            key: String(episode.id),
            title: episode.title,
            detail: `Folge ${episode.episodeNumber}${episode.episodeSuffix}`,
            score,
            episodeId: episode.id,
            tie: episode.episodeNumber,
          },
        ];
      })
    );
  }

  if (key === 'teams' || key === 'worstTeams') {
    // Wie in der PWA: Mittel aus Gesamtwertung und Team-Wertung der Folgen eines Teams
    type TeamGroup = { overall: number[]; team: number[]; cities: Map<string, number> };
    const groups = new Map<string, TeamGroup>();
    for (const episode of episodes) {
      const rating = byEpisode.get(episode.id);
      if (!rating || (rating.overall == null && rating.teamRating == null)) continue;
      for (const entry of episode.teams) {
        const group: TeamGroup = groups.get(entry.team) ?? { overall: [], team: [], cities: new Map() };
        if (rating.overall != null) group.overall.push(rating.overall);
        if (rating.teamRating != null) group.team.push(rating.teamRating);
        if (entry.city) group.cities.set(entry.city, (group.cities.get(entry.city) ?? 0) + 1);
        groups.set(entry.team, group);
      }
    }
    return sortEntries(
      [...groups.entries()].flatMap(([team, group]) => {
        const score = mean([mean(group.overall), mean(group.team)].filter((v): v is number => v != null));
        if (score == null) return [];
        const city = [...group.cities.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
        return [{ key: team, title: team, detail: city, score, team, tie: team }];
      })
    );
  }

  // Städte: Mittel der Gesamtwertungen aller Folgen mit Ermittlern aus dieser Stadt
  const cities = new Map<string, number[]>();
  for (const episode of episodes) {
    const overall = byEpisode.get(episode.id)?.overall;
    if (overall == null) continue;
    for (const city of new Set(episode.teams.map((entry) => entry.city).filter((c): c is string => !!c))) {
      cities.set(city, [...(cities.get(city) ?? []), overall]);
    }
  }
  return sortEntries(
    [...cities.entries()].map(([city, values]) => ({
      key: city,
      title: city,
      detail: `${values.length} ${values.length === 1 ? 'Folge' : 'Folgen'}`,
      score: mean(values)!,
      tie: city,
    }))
  );
}

export function formatScore(value: number | null) {
  return value == null ? '–/5' : `${value.toFixed(1).replace('.', ',')}/5`;
}
