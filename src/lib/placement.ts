import { supabase } from '@/lib/supabase';

/** Platz unter allen Nutzern nach Anzahl gesehener Fälle (Datenbankfunktion my_seen_placement). */
export type Placement = {
  place: number;
  participants: number;
  is_shared: boolean;
  next_place: number | null;
  behind: number | null;
  ahead: number | null;
};

/** null = noch nichts gesehen, also ohne Platzierung */
export async function fetchPlacement(): Promise<Placement | null> {
  const { data, error } = await supabase.rpc('my_seen_placement').maybeSingle();
  if (error) throw new Error(error.message);
  return data as Placement | null;
}

export function placementTitle(placement: Placement | null) {
  if (!placement) return 'Noch ohne Platzierung';
  return `Platz ${placement.place.toLocaleString('de-DE')} von ${placement.participants.toLocaleString('de-DE')}`;
}

const cases = (count: number) => `${count.toLocaleString('de-DE')} ${count === 1 ? 'Fall' : 'Fälle'}`;

/** Ansporn unter dem Platz; null, wenn es nichts zu vergleichen gibt. */
export function placementHint(placement: Placement | null) {
  if (!placement) return null;
  if (placement.behind != null) return `Noch ${cases(placement.behind)} bis Platz ${placement.next_place}`;
  if (placement.is_shared) return 'Geteilter erster Platz';
  if (placement.ahead != null) return `${cases(placement.ahead)} Vorsprung`;
  return null;
}
