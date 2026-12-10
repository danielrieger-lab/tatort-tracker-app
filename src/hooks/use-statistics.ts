import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useCatalog } from '@/hooks/use-catalog';
import { fetchStatRatings, type StatRating } from '@/lib/statistics';
import { useSession } from '@/providers/session-provider';

/** Katalog plus eigene Bewertungen; Bewertungen werden bei jedem Fokus neu geladen. */
export function useStatistics() {
  const { session } = useSession();
  const userId = session?.user.id;
  const { episodes, error: catalogError } = useCatalog();
  const [ratings, setRatings] = useState<StatRating[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let active = true;
      fetchStatRatings(userId)
        .then((result) => {
          if (!active) return;
          setRatings(result);
          setError(null);
        })
        .catch((err: Error) => active && setError(err.message));
      return () => {
        active = false;
      };
    }, [userId])
  );

  return { episodes, ratings, error: error ?? catalogError };
}
