import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { supabase } from '@/lib/supabase';

// Teambilder liegen im öffentlichen Supabase-Bucket "team-images"; teams.image nennt die Datei.
// Neue Bilder brauchen so keinen neuen App-Build. Die Zuordnung Team -> Datei wird lokal
// gespeichert, die Bilder selbst hält expo-image im Cache (Dateinamen enthalten einen Hash).
const BUCKET = 'team-images';
const CACHE_KEY = 'team-images-v1';

type TeamImages = Record<string, string>;

let images: TeamImages | null = null;
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function publish(next: TeamImages) {
  images = next;
  listeners.forEach((listener) => listener());
}

/** Lädt die Zuordnung Team -> Bild; ohne force nur einmal pro App-Start. */
export function loadTeamImages(force = false): Promise<void> {
  if (!force && loadPromise) return loadPromise;
  loadPromise = (async () => {
    if (!images) {
      try {
        const raw = await AsyncStorage.getItem(CACHE_KEY);
        if (raw) publish(JSON.parse(raw) as TeamImages);
      } catch {
        // Cache ist optional
      }
    }
    const { data, error } = await supabase.from('teams').select('name, image').not('image', 'is', null);
    if (error) throw new Error(error.message);
    const fresh: TeamImages = Object.fromEntries((data ?? []).map((row) => [row.name, row.image]));
    publish(fresh);
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(fresh)).catch(() => {});
  })().catch(() => {
    loadPromise = null; // beim nächsten Aufruf erneut versuchen
  });
  return loadPromise;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function imageUrl(file: string) {
  return supabase.storage.from(BUCKET).getPublicUrl(file).data.publicUrl;
}

/** Bildquelle des Teams für expo-image, oder null, wenn es (noch) kein Bild gibt. */
export function useTeamImage(team: string | null | undefined): { uri: string } | null {
  const current = useSyncExternalStore(subscribe, () => images);
  useEffect(() => {
    loadTeamImages();
  }, []);
  const file = team ? current?.[team] : undefined;
  return file ? { uri: imageUrl(file) } : null;
}
