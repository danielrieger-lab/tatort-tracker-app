export type EpisodeTeam = {
  position: number;
  city: string | null;
  team: string;
};

export type Episode = {
  id: number;
  episodeNumber: number;
  episodeSuffix: string;
  orfExclusive: boolean;
  title: string;
  broadcaster: string | null;
  airDate: string | null;
  investigators: string | null;
  notes: string | null;
  wikipediaTitle: string | null;
  teams: EpisodeTeam[];
};

export type CastMember = {
  position: number;
  actor: string;
  role: string;
};

export type MyRating = {
  episodeId: number;
  overall: number | null;
  watchCount: number;
  /** Zuletzt gesehen, ersatzweise Tag der Bewertung ("YYYY-MM-DD"); null = unbekannt */
  solvedOn: string | null;
};
