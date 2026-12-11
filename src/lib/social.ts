import { supabase } from '@/lib/supabase';

export type Friend = {
  id: string;
  displayName: string;
  avatar: string | null;
  memberNumber: number | null;
  /** gesehene Folgen des Freundes (für Dienstgrad und Fortschritt) */
  seen: { episodeId: number; watchCount: number; overall: number | null }[];
};

export type FriendComment = {
  userId: string;
  displayName: string;
  avatar: string | null;
  body: string;
  overall: number | null;
  updatedAt: string;
};

export async function fetchMyFriendCode(userId: string): Promise<string | null> {
  const { data, error } = await supabase.from('friend_codes').select('code').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.code ?? null;
}

async function fetchProfiles(ids: string[]) {
  if (ids.length === 0) return new Map<string, { displayName: string; avatar: string | null; memberNumber: number | null }>();
  const { data, error } = await supabase.from('profiles').select('*').in('id', ids); // "*": funktioniert auch, solange neuere Spalten fehlen
  if (error) throw new Error(error.message);
  return new Map(
    (data ?? []).map((row) => [
      row.id as string,
      {
        displayName: row.display_name as string,
        avatar: (row.avatar as string | null | undefined) ?? null,
        memberNumber: (row.member_number as number | null | undefined) ?? null,
      },
    ])
  );
}

export async function fetchFriends(userId: string): Promise<Friend[]> {
  const { data, error } = await supabase.from('friendships').select('friend_id').eq('user_id', userId);
  if (error) throw new Error(error.message);
  const ids = (data ?? []).map((row) => row.friend_id as string);
  const profiles = await fetchProfiles(ids);
  const seenByFriend = await Promise.all(
    ids.map(async (id) => {
      const { data: rows, error: seenError } = await supabase
        .from('ratings')
        .select('episode_id, watch_count, overall')
        .eq('user_id', id)
        .gt('watch_count', 0);
      if (seenError) throw new Error(seenError.message);
      return (rows ?? []).map((row) => ({
        episodeId: row.episode_id as number,
        watchCount: row.watch_count as number,
        overall: row.overall == null ? null : Number(row.overall),
      }));
    })
  );
  return ids
    .map((id, index) => ({
      id,
      displayName: profiles.get(id)?.displayName ?? 'Unbekannt',
      avatar: profiles.get(id)?.avatar ?? null,
      memberNumber: profiles.get(id)?.memberNumber ?? null,
      seen: seenByFriend[index],
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, 'de'));
}

export async function addFriend(code: string): Promise<void> {
  const { error } = await supabase.rpc('add_friend', { friend_code: code });
  if (error) throw new Error(error.message);
}

export async function removeFriend(friendId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_friend', { friend: friendId });
  if (error) throw new Error(error.message);
}

/** Kommentare der Freunde zu einer Folge (die Datenbank liefert nur eigene und die von Freunden). */
export async function fetchFriendComments(episodeId: number, userId: string): Promise<FriendComment[]> {
  const { data, error } = await supabase
    .from('rating_comments')
    .select('user_id, body, updated_at')
    .eq('episode_id', episodeId)
    .neq('user_id', userId)
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  const rows = (data ?? []).filter((row) => (row.body as string).trim().length > 0);
  const ids = rows.map((row) => row.user_id as string);
  const [profiles, ratings] = await Promise.all([
    fetchProfiles(ids),
    ids.length
      ? supabase.from('ratings').select('user_id, overall').eq('episode_id', episodeId).in('user_id', ids)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const overallBy = new Map((ratings.data ?? []).map((row) => [row.user_id as string, row.overall == null ? null : Number(row.overall)]));
  return rows.map((row) => ({
    userId: row.user_id as string,
    displayName: profiles.get(row.user_id as string)?.displayName ?? 'Unbekannt',
    avatar: profiles.get(row.user_id as string)?.avatar ?? null,
    body: row.body as string,
    overall: overallBy.get(row.user_id as string) ?? null,
    updatedAt: row.updated_at as string,
  }));
}

export function formatFriendCode(code: string) {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}
