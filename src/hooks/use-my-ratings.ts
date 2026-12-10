import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { fetchMyRatings } from '@/lib/catalog';
import type { MyRating } from '@/lib/types';
import { useSession } from '@/providers/session-provider';

/** Eigene Bewertungen; wird bei jedem Fokus des Screens neu geladen. */
export function useMyRatings() {
  const { session } = useSession();
  const userId = session?.user.id;
  const [ratings, setRatings] = useState<Map<number, MyRating>>(new Map());

  const reload = useCallback(async () => {
    if (!userId) return;
    try {
      setRatings(await fetchMyRatings(userId));
    } catch {
      // Bewertungen sind nur Zusatzinfo in der Liste
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  return { ratings, reload };
}
