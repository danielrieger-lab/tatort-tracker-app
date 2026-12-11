import { useCallback, useEffect, useRef, useState } from 'react';

import { todayIso } from '@/lib/catalog';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session-provider';

export const RATING_CATEGORIES = [
  { key: 'caseQuality', label: 'Fallqualität' },
  { key: 'teamRating', label: 'Team' },
  { key: 'direction', label: 'Inszenierung' },
  { key: 'suspense', label: 'Spannung' },
] as const;

export type CategoryKey = (typeof RATING_CATEGORIES)[number]['key'] | 'scariness';

export type RatingState = {
  caseQuality: number | null;
  teamRating: number | null;
  direction: number | null;
  suspense: number | null;
  scariness: number | null;
  firstSeen: string | null; // "YYYY-MM-DD"
  lastSeen: string | null; // "YYYY-MM-DD", nur bei watchCount > 1
  watchCount: number;
  favoriteCharacter: string | null;
  hatedCharacter: string | null;
};

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const EMPTY: RatingState = {
  caseQuality: null,
  teamRating: null,
  direction: null,
  suspense: null,
  scariness: null,
  firstSeen: null,
  lastSeen: null,
  watchCount: 0,
  favoriteCharacter: null,
  hatedCharacter: null,
};

const SAVE_DELAY_MS = 600;

/** Durchschnitt nur über die vergebenen Kategorien (wie die Datenbank); "gruselig" zählt nicht mit. */
export function overallOf(state: RatingState) {
  const values = RATING_CATEGORIES.map(({ key }) => state[key]).filter((v): v is number => v != null);
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
}

/** Wie in der PWA: Wer bewertet oder ein Datum einträgt, hat die Folge mindestens einmal gesehen. */
export function minimumWatchCount(state: RatingState) {
  const hasRating = [...RATING_CATEGORIES.map(({ key }) => state[key]), state.scariness].some((v) => v != null);
  return hasRating || state.firstSeen ? 1 : 0;
}

/**
 * Datumsregeln beim Ändern von "gesehen":
 * - von 0 auf 1 erhöht → "zuerst gesehen" = heute (falls noch leer)
 * - auf mehr als 1 erhöht → "zuletzt gesehen" = heute
 * - auf 1 oder weniger gesenkt → "zuletzt gesehen" entfällt
 */
export function applyWatchCountChange(current: RatingState, next: RatingState, today: string): RatingState {
  if (next.watchCount > current.watchCount) {
    if (current.watchCount === 0 && !next.firstSeen) next = { ...next, firstSeen: today };
    if (next.watchCount > 1) next = { ...next, lastSeen: today };
  }
  if (next.watchCount <= 1 && next.lastSeen) next = { ...next, lastSeen: null };
  return next;
}

function isEmpty(state: RatingState) {
  return (Object.keys(EMPTY) as (keyof RatingState)[]).every((key) => state[key] === EMPTY[key]);
}

function toRow(state: RatingState) {
  return {
    case_quality: state.caseQuality,
    team_rating: state.teamRating,
    direction: state.direction,
    suspense: state.suspense,
    scariness: state.scariness,
    first_seen: state.firstSeen,
    last_seen: state.lastSeen,
    watch_count: state.watchCount,
    favorite_character: state.favoriteCharacter,
    hated_character: state.hatedCharacter,
  };
}

type RatingRow = ReturnType<typeof toRow>;

function fromRow(row: RatingRow): RatingState {
  return {
    caseQuality: row.case_quality,
    teamRating: row.team_rating,
    direction: row.direction,
    suspense: row.suspense,
    scariness: row.scariness,
    firstSeen: row.first_seen,
    lastSeen: row.last_seen,
    watchCount: row.watch_count,
    favoriteCharacter: row.favorite_character,
    hatedCharacter: row.hated_character,
  };
}

/**
 * Eigene Bewertung, Kommentar (für Freunde) und private Notiz einer Folge.
 * Änderungen erscheinen sofort und werden kurz verzögert in Supabase gespeichert;
 * beim Verlassen des Screens wird Ausstehendes sofort gespeichert.
 */
export function useEpisodeRating(episodeId: number) {
  const { session } = useSession();
  const userId = session?.user.id ?? null;

  const [rating, setRating] = useState<RatingState>(EMPTY);
  const [note, setNoteState] = useState('');
  const [privateNote, setPrivateNoteState] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState<SaveStatus>('idle');

  const pendingRating = useRef<RatingState | null>(null);
  const pendingNote = useRef<string | null>(null);
  const pendingPrivateNote = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Laden
  useEffect(() => {
    if (!userId) return;
    let active = true;
    (async () => {
      const [ratingResult, noteResult, privateResult] = await Promise.all([
        supabase
          .from('ratings')
          .select('case_quality, team_rating, direction, suspense, scariness, first_seen, last_seen, watch_count, favorite_character, hated_character')
          .eq('user_id', userId)
          .eq('episode_id', episodeId)
          .maybeSingle(),
        supabase
          .from('rating_comments')
          .select('body')
          .eq('user_id', userId)
          .eq('episode_id', episodeId)
          .maybeSingle(),
        supabase
          .from('private_notes')
          .select('body')
          .eq('user_id', userId)
          .eq('episode_id', episodeId)
          .maybeSingle(),
      ]);
      if (!active) return;
      const error = ratingResult.error ?? noteResult.error ?? privateResult.error;
      if (error) {
        setLoadError(error.message);
      } else {
        if (ratingResult.data) setRating(fromRow(ratingResult.data as RatingRow));
        setNoteState((noteResult.data?.body as string | undefined) ?? '');
        setPrivateNoteState((privateResult.data?.body as string | undefined) ?? '');
      }
      setIsLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [userId, episodeId]);

  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!userId) return;
    const nextRating = pendingRating.current;
    const nextNote = pendingNote.current;
    const nextPrivateNote = pendingPrivateNote.current;
    pendingRating.current = null;
    pendingNote.current = null;
    pendingPrivateNote.current = null;
    if (nextRating === null && nextNote === null && nextPrivateNote === null) return;

    setStatus('saving');
    const errors: string[] = [];

    if (nextRating) {
      const { error } = isEmpty(nextRating)
        ? await supabase.from('ratings').delete().eq('user_id', userId).eq('episode_id', episodeId)
        : await supabase
            .from('ratings')
            .upsert({ user_id: userId, episode_id: episodeId, ...toRow(nextRating) }, { onConflict: 'user_id,episode_id' });
      if (error) {
        errors.push(error.message);
        pendingRating.current ??= nextRating; // für "Erneut versuchen" aufheben
      }
    }

    if (nextNote !== null) {
      const body = nextNote.trim();
      const { error } = body
        ? await supabase
            .from('rating_comments')
            .upsert({ user_id: userId, episode_id: episodeId, body: nextNote }, { onConflict: 'user_id,episode_id' })
        : await supabase.from('rating_comments').delete().eq('user_id', userId).eq('episode_id', episodeId);
      if (error) {
        errors.push(error.message);
        pendingNote.current ??= nextNote;
      }
    }

    if (nextPrivateNote !== null) {
      const { error } = nextPrivateNote.trim()
        ? await supabase
            .from('private_notes')
            .upsert({ user_id: userId, episode_id: episodeId, body: nextPrivateNote }, { onConflict: 'user_id,episode_id' })
        : await supabase.from('private_notes').delete().eq('user_id', userId).eq('episode_id', episodeId);
      if (error) {
        errors.push(error.message);
        pendingPrivateNote.current ??= nextPrivateNote;
      }
    }

    setStatus(errors.length ? 'error' : 'saved');
  }, [userId, episodeId]);

  const scheduleSave = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      flush();
    }, SAVE_DELAY_MS);
  }, [flush]);

  // Beim Verlassen nichts verlieren
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);
  useEffect(() => () => void flushRef.current(), []);

  const update = useCallback(
    (patch: Partial<RatingState>) => {
      setRating((current) => {
        let next = { ...current, ...patch };
        next.watchCount = Math.max(next.watchCount, minimumWatchCount(next));
        if (patch.watchCount !== undefined) next = applyWatchCountChange(current, next, todayIso());
        pendingRating.current = next;
        return next;
      });
      scheduleSave();
    },
    [scheduleSave]
  );

  const setNote = useCallback(
    (value: string) => {
      setNoteState(value);
      pendingNote.current = value;
      scheduleSave();
    },
    [scheduleSave]
  );

  const setPrivateNote = useCallback(
    (value: string) => {
      setPrivateNoteState(value);
      pendingPrivateNote.current = value;
      scheduleSave();
    },
    [scheduleSave]
  );

  return { rating, note, update, setNote, privateNote, setPrivateNote, isLoading, loadError, status, retry: flush };
}
