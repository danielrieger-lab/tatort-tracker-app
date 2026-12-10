import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchFriendComments, type FriendComment } from '@/lib/social';
import { formatScore } from '@/lib/statistics';
import { useSession } from '@/providers/session-provider';

/** Kommentare der Freunde zu einer Folge. */
export function FriendComments({ episodeId }: { episodeId: number }) {
  const theme = useTheme();
  const { session } = useSession();
  const userId = session?.user.id;
  const [comments, setComments] = useState<FriendComment[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let active = true;
      fetchFriendComments(episodeId, userId)
        .then((result) => active && setComments(result))
        .catch(() => active && setComments([]));
      return () => {
        active = false;
      };
    }, [episodeId, userId])
  );

  if (comments == null) return null;
  if (comments.length === 0) {
    return (
      <ThemedText themeColor="textSecondary">
        Noch keine Kommentare von Freunden. Freunde fügst du auf der Social-Seite hinzu.
      </ThemedText>
    );
  }

  return (
    <View>
    {comments.map((comment, index) => (
      <View
        key={comment.userId}
        style={[styles.comment, index > 0 && { borderTopColor: theme.cardBorder, borderTopWidth: StyleSheet.hairlineWidth }]}>
        <View style={styles.header}>
          {comment.avatar ? (
            <Image source={{ uri: comment.avatar }} style={styles.avatar} contentFit="cover" />
          ) : (
            <View style={[styles.avatar, { backgroundColor: theme.menu }]} />
          )}
          <ThemedText style={styles.name} numberOfLines={1}>
            {comment.displayName}
          </ThemedText>
          {comment.overall != null && <ThemedText type="smallBold">{formatScore(comment.overall)}</ThemedText>}
        </View>
        <ThemedText>{comment.body}</ThemedText>
      </View>
    ))}
    </View>
  );
}

const styles = StyleSheet.create({
  comment: {
    gap: Spacing.two,
    paddingTop: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  name: {
    flex: 1,
    fontFamily: Fonts.black,
    fontSize: 15,
  },
});
