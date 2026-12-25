import { useEffect, useState } from 'react';

import type { SaveStatus } from '@/hooks/use-episode-rating';
import { supabase } from '@/lib/supabase';

export type CommunityAverage = {
  /** null ohne Bewertungen */
  average: number | null;
  /** Anzahl der Bewertungen, aus denen der Durchschnitt entsteht; null solange nicht geladen */
  count: number | null;
};

/**
 * Durchschnittliche Gesamtbewertung einer Folge über alle Nutzer samt Anzahl der Bewertungen.
 * Lädt neu, sobald die eigene Bewertung gespeichert ist, weil sie mitzählt.
 */
export function useCommunityAverage(episodeId: number, saveStatus: SaveStatus): CommunityAverage {
  const [community, setCommunity] = useState<CommunityAverage>({ average: null, count: null });
  const isSettled = saveStatus === 'idle' || saveStatus === 'saved';

  useEffect(() => {
    if (!isSettled) return;
    let active = true;
    supabase
      .from('episode_stats')
      .select('avg_overall, rating_count')
      .eq('episode_id', episodeId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active || error) return; // ohne Netz bleibt der letzte Wert stehen
        setCommunity({
          average: data?.avg_overall == null ? null : Number(data.avg_overall),
          count: Number(data?.rating_count ?? 0),
        });
      });
    return () => {
      active = false;
    };
  }, [episodeId, isSettled]);

  return community;
}
