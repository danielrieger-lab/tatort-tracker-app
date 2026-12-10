import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session-provider';

export type Profile = {
  displayName: string;
  avatar: string | null;
  /** false, solange die Migration für Profilbilder noch nicht eingespielt ist */
  avatarSupported: boolean;
};

export function useProfile() {
  const { session } = useSession();
  const userId = session?.user.id;
  const [profile, setProfile] = useState<Profile | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const withAvatar = await supabase.from('profiles').select('display_name, avatar').eq('id', userId).maybeSingle();
    if (!withAvatar.error) {
      setProfile({
        displayName: withAvatar.data?.display_name ?? session?.user.email ?? '',
        avatar: withAvatar.data?.avatar ?? null,
        avatarSupported: true,
      });
      return;
    }
    // Spalte "avatar" fehlt noch → ohne Profilbild weitermachen
    const basic = await supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle();
    setProfile({
      displayName: basic.data?.display_name ?? session?.user.email ?? '',
      avatar: null,
      avatarSupported: false,
    });
  }, [userId, session?.user.email]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  return { profile, setAvatar: (avatar: string) => setProfile((p) => (p ? { ...p, avatar } : p)), reload: load };
}
