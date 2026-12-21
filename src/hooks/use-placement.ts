import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { fetchPlacement, type Placement } from '@/lib/placement';
import { useSession } from '@/providers/session-provider';

/**
 * Eigener Platz unter allen Nutzern; wird bei jedem Fokus neu geladen.
 * undefined = (noch) nicht geladen, null = ohne Platzierung.
 */
export function usePlacement() {
  const { session } = useSession();
  const userId = session?.user.id;
  const [placement, setPlacement] = useState<Placement | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let active = true;
      fetchPlacement()
        .then((result) => active && setPlacement(result))
        .catch(() => {
          // Der Platz ist nur Zusatzinfo: ohne Netz bleibt der letzte Stand stehen
        });
      return () => {
        active = false;
      };
    }, [userId])
  );

  return placement;
}
