import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session-provider';

export type Profile = {
  displayName: string;
  avatar: string | null;
  /** false, solange die Migration für Profilbilder noch nicht eingespielt ist */
  avatarSupported: boolean;
  /** Mitgliedsnummer (angezeigt als T0001), null solange die Migration fehlt */
  memberNumber: number | null;
};

export function useProfile() {
  const { session } = useSession();
  const userId = session?.user.id;
  const [profile, setProfile] = useState<Profile | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    // "*": funktioniert auch, solange neuere Spalten (avatar, member_number) noch fehlen
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    setProfile({
      displayName: (data?.display_name as string | undefined) ?? session?.user.email ?? '',
      avatar: (data?.avatar as string | null | undefined) ?? null,
      avatarSupported: data != null && 'avatar' in data,
      memberNumber: (data?.member_number as number | null | undefined) ?? null,
    });
  }, [userId, session?.user.email]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  /** Neuen Anzeigenamen speichern (1–40 Zeichen, wie in der Datenbank). */
  const saveDisplayName = useCallback(
    async (name: string) => {
      const trimmed = name.trim().replace(/\s+/g, ' ');
      if (!userId) throw new Error('Nicht angemeldet.');
      if (trimmed.length < 1 || trimmed.length > 40) throw new Error('Der Anzeigename muss 1 bis 40 Zeichen lang sein.');
      const { error } = await supabase.from('profiles').update({ display_name: trimmed }).eq('id', userId);
      if (error) throw new Error(error.message);
      setProfile((p) => (p ? { ...p, displayName: trimmed } : p));
      return trimmed;
    },
    [userId]
  );

  return {
    profile,
    setAvatar: (avatar: string) => setProfile((p) => (p ? { ...p, avatar } : p)),
    saveDisplayName,
    reload: load,
  };
}
