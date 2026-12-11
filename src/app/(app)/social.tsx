import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFloatingTabBarInset } from '@/components/pwa-tab-bar';
import { FriendCard } from '@/components/social/friend-card';
import { ThemedText } from '@/components/themed-text';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useCatalog } from '@/hooks/use-catalog';
import { useTheme } from '@/hooks/use-theme';
import { todayIso } from '@/lib/catalog';
import { addFriend, type Friend, fetchFriends, fetchMyFriendCode, formatFriendCode, removeFriend } from '@/lib/social';
import { sharedHighlights } from '@/lib/shared-highlights';
import { fetchStatRatings, formatPercent, type StatRating, seenSummary } from '@/lib/statistics';
import { useSession } from '@/providers/session-provider';

export default function SocialScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = useFloatingTabBarInset();
  const { session } = useSession();
  const userId = session?.user.id;
  const { episodes } = useCatalog();
  const { width: screenWidth } = useWindowDimensions();
  const [myCode, setMyCode] = useState<string | null>(null);
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [myRatings, setMyRatings] = useState<StatRating[]>([]);

  const today = todayIso();

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const [codeResult, friendList, ownRatings] = await Promise.all([
        fetchMyFriendCode(userId),
        fetchFriends(userId),
        fetchStatRatings(userId),
      ]);
      setMyCode(codeResult);
      setFriends(friendList);
      setMyRatings(ownRatings);
      setLoadError(null);
    } catch (err) {
      setLoadError((err as Error).message);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const submit = async () => {
    if (code.length !== 6 || busy) return;
    setBusy(true);
    setStatus(null);
    try {
      await addFriend(code);
      setCode('');
      setStatus({ text: 'Freund hinzugefügt.' });
      await load();
    } catch (err) {
      setStatus({ text: (err as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = (friend: Friend) => {
    Alert.alert('Freund entfernen?', `${friend.displayName} sieht dann deine Kommentare nicht mehr – und du die von ${friend.displayName} auch nicht.`, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Entfernen',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeFriend(friend.id);
            await load();
          } catch (err) {
            setStatus({ text: (err as Error).message, error: true });
          }
        },
      },
    ]);
  };

  const shareCode = () => {
    if (myCode) Share.share({ message: `Mein Freundescode für den Tatort Tracker: ${myCode}` });
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        scrollIndicatorInsets={{ bottom: bottomInset }}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.four, paddingBottom: bottomInset + Spacing.four }]}>
        {/* Überschrift ganz oben */}
        <View style={styles.header}>
          <ThemedText style={styles.eyebrow}>Gemeinsam schauen</ThemedText>
          <ThemedText style={styles.title}>Social</ThemedText>
        </View>

        {/* Visitenkarten der Freunde */}
        {friends && friends.length > 0 && (() => {
          const available = Math.min(screenWidth, MaxContentWidth) - 40;
          // bei mehreren Freunden ragt die nächste Karte ein Stück herein
          const cardWidth = friends.length > 1 ? available - 28 : available;
          return (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={cardWidth + 12}
              decelerationRate="fast"
              style={styles.cards}
              contentContainerStyle={styles.cardsContent}
              accessibilityLabel="Visitenkarten deiner Freunde">
              {friends.map((friend) => {
                const progress = seenSummary(episodes ?? [], friend.seen, today);
                return (
                  <FriendCard
                    key={friend.id}
                    width={cardWidth}
                    displayName={friend.displayName}
                    avatar={friend.avatar}
                    memberNumber={friend.memberNumber}
                    rank={progress.rank}
                    highlights={sharedHighlights(episodes ?? [], myRatings, friend.seen)}
                  />
                );
              })}
            </ScrollView>
          );
        })()}

        {/* Eigener Freundescode */}
        <View style={styles.codeBlock}>
          <ThemedText style={styles.eyebrow}>Dein Freundescode</ThemedText>
          {myCode ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Dein Freundescode ${myCode.split('').join(' ')}, teilen`} onPress={shareCode}>
              <ThemedText style={styles.myCode}>{formatFriendCode(myCode)}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                Antippen zum Teilen
              </ThemedText>
            </Pressable>
          ) : loadError ? (
            <ThemedText type="small" themeColor="danger" style={styles.center}>
              {loadError}
            </ThemedText>
          ) : (
            <ActivityIndicator color={theme.text} style={styles.codeLoading} />
          )}
        </View>

        <View style={[styles.panel, { backgroundColor: theme.panel }]}>
          <ThemedText style={styles.label}>FREUNDESCODE</ThemedText>
          <View style={styles.form}>
            <TextInput
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              placeholderTextColor="rgba(244, 241, 232, 0.4)"
              keyboardType="number-pad"
              maxLength={6}
              accessibilityLabel="Freundescode eingeben"
              onSubmitEditing={submit}
              style={[styles.input, { backgroundColor: theme.input, borderColor: theme.inputBorder, color: theme.text }]}
            />
            <Pressable
              accessibilityRole="button"
              disabled={code.length !== 6 || busy}
              onPress={submit}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: theme.accent, opacity: code.length !== 6 || busy ? 0.5 : pressed ? 0.8 : 1 },
              ]}>
              {busy ? <ActivityIndicator color={theme.text} /> : <ThemedText type="smallBold">Hinzufügen</ThemedText>}
            </Pressable>
          </View>
          {status && (
            <ThemedText type="small" themeColor={status.error ? 'danger' : 'text'} style={styles.status}>
              {status.text}
            </ThemedText>
          )}
        </View>

        <ThemedText style={styles.sectionTitle}>Deine Freunde</ThemedText>
        {friends == null ? (
          !loadError && <ActivityIndicator color={theme.text} />
        ) : friends.length === 0 ? (
          <ThemedText themeColor="textSecondary">Noch keine Freunde. Teile deinen Code oder gib den Code eines Freundes ein.</ThemedText>
        ) : (
          friends.map((friend) => {
            const progress = seenSummary(episodes ?? [], friend.seen, today);
            const { rank } = progress;
            return (
              <View key={friend.id} style={[styles.friend, { backgroundColor: theme.nav }]}>
                {friend.avatar ? (
                  <Image source={{ uri: friend.avatar }} style={styles.avatar} contentFit="cover" />
                ) : (
                  <View style={[styles.avatar, styles.avatarEmpty]} />
                )}
                <View style={styles.friendText}>
                  <ThemedText style={[styles.friendName, { color: theme.onNav }]} numberOfLines={1}>
                    {rank.short} {friend.displayName}
                  </ThemedText>
                  <ThemedText style={[styles.friendRank, { color: theme.onNav }]}>{rank.title}</ThemedText>
                  <ThemedText style={[styles.friendProgress, { color: theme.onNav }]}>
                    {formatPercent(progress.percent)} · {progress.rated}/{progress.total.toLocaleString('de-DE')} Fällen
                  </ThemedText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${friend.displayName} entfernen`}
                  hitSlop={8}
                  onPress={() => confirmRemove(friend)}>
                  <ThemedText style={[styles.remove, { color: theme.onNav }]}>Entfernen</ThemedText>
                </Pressable>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    gap: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  cards: {
    marginHorizontal: -20,
  },
  cardsContent: {
    paddingHorizontal: 20,
    gap: 12,
  },
  codeBlock: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  myCode: {
    fontFamily: Fonts.black,
    fontSize: 48,
    lineHeight: 56,
    letterSpacing: 4,
    textAlign: 'center',
  },
  codeLoading: {
    marginVertical: Spacing.four,
  },
  center: {
    textAlign: 'center',
  },
  header: {
    gap: Spacing.two,
  },
  eyebrow: {
    fontFamily: Fonts.black,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: Fonts.black,
    fontSize: 44,
    lineHeight: 46,
  },
  panel: {
    padding: 24,
    borderRadius: 18,
    gap: Spacing.two,
  },
  label: {
    fontFamily: Fonts.black,
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 0.5,
  },
  form: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'stretch',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontFamily: Fonts.light,
    fontSize: 18,
    letterSpacing: 4,
  },
  button: {
    borderRadius: 4,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 110,
  },
  status: {
    marginTop: Spacing.one,
  },
  sectionTitle: {
    fontFamily: Fonts.black,
    fontSize: 22,
    lineHeight: 26,
    marginBottom: -Spacing.two,
  },
  friend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 8,
    marginTop: -Spacing.two,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  avatarEmpty: {
    backgroundColor: 'rgba(46, 20, 86, 0.25)',
  },
  friendText: {
    flex: 1,
    gap: 2,
  },
  friendName: {
    fontFamily: Fonts.black,
    fontSize: 17,
    lineHeight: 21,
  },
  friendRank: {
    fontSize: 15,
    lineHeight: 19,
  },
  friendProgress: {
    fontSize: 12,
    lineHeight: 16,
  },
  remove: {
    fontSize: 12,
    lineHeight: 16,
    textDecorationLine: 'underline',
  },
});
