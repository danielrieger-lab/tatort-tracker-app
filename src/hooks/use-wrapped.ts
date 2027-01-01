import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { todayIso } from '@/lib/catalog';
import type { Episode } from '@/lib/types';
import { buildWrapped, fetchWrappedRatings, wrappedYear, type WrappedRating } from '@/lib/wrapped';
import { useSession } from '@/providers/session-provider';

/** Jahresrückblick des angemeldeten Nutzers; null, solange nichts geladen oder gesehen ist. */
export function useWrapped(episodes: Episode[] | null) {
  const { session } = useSession();
  const userId = session?.user.id;
  const [ratings, setRatings] = useState<WrappedRating[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let active = true;
      fetchWrappedRatings(userId)
        .then((result) => active && setRatings(result))
        .catch(() => {
          // ohne Netz bleibt der letzte Stand stehen
        });
      return () => {
        active = false;
      };
    }, [userId])
  );

  return useMemo(
    () => (episodes && ratings ? buildWrapped(episodes, ratings, wrappedYear(todayIso())) : null),
    [episodes, ratings]
  );
}
