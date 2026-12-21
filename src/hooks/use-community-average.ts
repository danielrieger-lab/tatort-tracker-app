import { useEffect, useState } from 'react';

import type { SaveStatus } from '@/hooks/use-episode-rating';
import { supabase } from '@/lib/supabase';

/**
 * Durchschnittliche Gesamtbewertung einer Folge über alle Nutzer; null ohne Bewertungen.
 * Lädt neu, sobald die eigene Bewertung gespeichert ist, weil sie mitzählt.
 */
export function useCommunityAverage(episodeId: number, saveStatus: SaveStatus) {
  const [average, setAverage] = useState<number | null>(null);
  const isSettled = saveStatus === 'idle' || saveStatus === 'saved';

  useEffect(() => {
    if (!isSettled) return;
    let active = true;
    supabase
      .from('episode_stats')
      .select('avg_overall')
      .eq('episode_id', episodeId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active || error) return; // ohne Netz bleibt der letzte Wert stehen
        setAverage(data?.avg_overall == null ? null : Number(data.avg_overall));
      });
    return () => {
      active = false;
    };
  }, [episodeId, isSettled]);

  return average;
}
