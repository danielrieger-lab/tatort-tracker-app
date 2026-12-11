import type { Episode } from '@/lib/types';

/** Bewertung eines Nutzers für die Berechnung (eigene oder die eines Freundes). */
export type HighlightRating = { episodeId: number; overall: number | null; watchCount: number };

export type SharedHighlights = {
  /** Folge, die beide bewertet haben, mit dem höchsten Mittelwert der beiden Gesamtwertungen */
  episode: { episode: Episode; score: number } | null;
  /** Team mit dem besten gemeinsamen Mittelwert (Mittel aus beiden Team-Durchschnitten) */
  team: { name: string; score: number; episodes: number } | null;
  /** Stadt, in der beide zusammen die meisten Folgen gesehen haben */
  city: { name: string; episodes: number } | null;
};

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

function teamAverages(episodesById: Map<number, Episode>, ratings: HighlightRating[]) {
  const scores = new Map<string, number[]>();
  for (const rating of ratings) {
    if (rating.overall == null) continue;
    const episode = episodesById.get(rating.episodeId);
    if (!episode) continue;
    for (const name of new Set(episode.teams.map((t) => t.team))) {
      scores.set(name, [...(scores.get(name) ?? []), rating.overall]);
    }
  }
  return scores;
}

export function sharedHighlights(episodes: Episode[], mine: HighlightRating[], theirs: HighlightRating[]): SharedHighlights {
  const episodesById = new Map(episodes.map((e) => [e.id, e]));
  const theirsById = new Map(theirs.map((r) => [r.episodeId, r]));

  // 1. Gemeinsame Folge
  let bestEpisode: SharedHighlights['episode'] = null;
  for (const own of mine) {
    const other = theirsById.get(own.episodeId);
    const episode = episodesById.get(own.episodeId);
    if (!other || !episode || own.overall == null || other.overall == null) continue;
    const score = (own.overall + other.overall) / 2;
    if (
      !bestEpisode ||
      score > bestEpisode.score ||
      (score === bestEpisode.score && (episode.airDate ?? '') > (bestEpisode.episode.airDate ?? ''))
    ) {
      bestEpisode = { episode, score };
    }
  }

  // 2. Gemeinsames Lieblingsteam
  const myTeams = teamAverages(episodesById, mine);
  const theirTeams = teamAverages(episodesById, theirs);
  let bestTeam: SharedHighlights['team'] = null;
  for (const [name, ownScores] of myTeams) {
    const otherScores = theirTeams.get(name);
    if (!otherScores) continue;
    const score = (mean(ownScores) + mean(otherScores)) / 2;
    const count = ownScores.length + otherScores.length;
    if (
      !bestTeam ||
      score > bestTeam.score ||
      (score === bestTeam.score && (count > bestTeam.episodes || (count === bestTeam.episodes && name.localeCompare(bestTeam.name, 'de') < 0)))
    ) {
      bestTeam = { name, score, episodes: count };
    }
  }

  // 3. Stadt mit den meisten gemeinsam gesehenen Folgen
  const cityCounts = new Map<string, number>();
  for (const own of mine) {
    const other = theirsById.get(own.episodeId);
    const episode = episodesById.get(own.episodeId);
    if (!other || !episode || own.watchCount <= 0 || other.watchCount <= 0) continue;
    for (const city of new Set(episode.teams.map((t) => t.city).filter((c): c is string => !!c))) {
      cityCounts.set(city, (cityCounts.get(city) ?? 0) + 1);
    }
  }
  let bestCity: SharedHighlights['city'] = null;
  for (const [name, count] of cityCounts) {
    if (!bestCity || count > bestCity.episodes || (count === bestCity.episodes && name.localeCompare(bestCity.name, 'de') < 0)) {
      bestCity = { name, episodes: count };
    }
  }

  return { episode: bestEpisode, team: bestTeam, city: bestCity };
}
