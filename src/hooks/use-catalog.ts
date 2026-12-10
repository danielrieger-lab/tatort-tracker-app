import { useCallback, useEffect, useState } from 'react';

import { fetchCatalog, readCachedCatalog, writeCachedCatalog } from '@/lib/catalog';
import type { Episode } from '@/lib/types';

// Im Speicher geteilt, damit Detailseiten die Folge ohne neue Abfrage finden.
let memoryCatalog: Episode[] | null = null;
const listeners = new Set<(episodes: Episode[]) => void>();

function publish(episodes: Episode[]) {
  memoryCatalog = episodes;
  listeners.forEach((listener) => listener(episodes));
}

let loadPromise: Promise<void> | null = null;

async function loadCatalog(force: boolean) {
  if (!force && loadPromise) return loadPromise;
  loadPromise = (async () => {
    if (!memoryCatalog) {
      const cached = await readCachedCatalog();
      if (cached?.length) publish(cached);
    }
    const fresh = await fetchCatalog();
    publish(fresh);
    await writeCachedCatalog(fresh);
  })();
  try {
    await loadPromise;
  } catch (error) {
    loadPromise = null;
    throw error;
  }
}

export function useCatalog() {
  const [episodes, setEpisodes] = useState<Episode[] | null>(memoryCatalog);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    listeners.add(setEpisodes);
    loadCatalog(false).catch((err: Error) => setError(err.message));
    return () => {
      listeners.delete(setEpisodes);
    };
  }, []);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    setError(null);
    try {
      await loadCatalog(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  return { episodes, error, isRefreshing, refresh };
}

export function useEpisode(id: number) {
  const { episodes } = useCatalog();
  return episodes?.find((episode) => episode.id === id) ?? null;
}
