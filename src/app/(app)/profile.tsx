import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IrisCropper } from '@/components/profile/iris-cropper';
import { ProfileSheet } from '@/components/profile/profile-sheet';
import { StatModal } from '@/components/profile/stat-modal';
import { useFloatingTabBarInset } from '@/components/pwa-tab-bar';
import { ThemedText } from '@/components/themed-text';
import { formatMemberNumber, RING_INNER, RING_IRIS, RING_OUTER } from '@/constants/avatar';
import { Paper, paperColor } from '@/components/wrapped/post-it';
import { WrappedModal } from '@/components/wrapped/wrapped-modal';
import { Fonts, Spacing } from '@/constants/theme';
import { usePlacement } from '@/hooks/use-placement';
import { useProfile } from '@/hooks/use-profile';
import { useStatistics } from '@/hooks/use-statistics';
import { useTheme } from '@/hooks/use-theme';
import { useWrapped } from '@/hooks/use-wrapped';
import { chooseAvatarSource, type CropRect, loadAvatarImage, saveAvatarCrop, type SourceImage } from '@/lib/avatar';
import { todayIso } from '@/lib/catalog';
import { placementHint, placementTitle } from '@/lib/placement';
import {
  averageOverall,
  buildRanking,
  categoryAverages,
  formatScore,
  RANKINGS,
  formatPercent,
  seenSummary,
  type RankingKey,
} from '@/lib/statistics';
import { useSession } from '@/providers/session-provider';

type MenuKey = RankingKey | 'average';

const MENU: MenuKey[] = ['best', 'worst', 'teams', 'worstTeams', 'cities', 'worstCities', 'average', 'scary'];

// Maße der PWA (Mobilansicht)
const LINE_Y = 115;
const RADAR = 230;
const WRAPPED_WIDTH = 132;
const WRAPPED_HEIGHT = 74;
/** So weit ragt das Post-it ins Menü; darunter beginnt dessen erste Zeile. */
const WRAPPED_OVERLAP = 30;

export default function ProfileScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = useFloatingTabBarInset();
  const { session, signOut } = useSession();
  const { profile, setAvatar, saveDisplayName } = useProfile();
  const [profileOpen, setProfileOpen] = useState(false);
  const { episodes, ratings, error } = useStatistics();
  const placement = usePlacement();
  const wrapped = useWrapped(episodes);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [open, setOpen] = useState<MenuKey | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [cropImage, setCropImage] = useState<SourceImage | null>(null);

  const summary = useMemo(
    () => (episodes && ratings ? seenSummary(episodes, ratings, todayIso()) : null),
    [episodes, ratings]
  );
  const average = ratings ? averageOverall(ratings) : null;
  const rank = summary?.rank ?? { short: '', title: '' };

  const entries = useMemo(() => {
    if (!open || !episodes || !ratings) return [];
    return open === 'average' ? categoryAverages(ratings) : buildRanking(open, episodes, ratings);
  }, [open, episodes, ratings]);

  const changeAvatar = async () => {
    if (!session || savingAvatar) return;
    if (profile && !profile.avatarSupported) {
      setStatus('Profilbilder sind noch nicht eingerichtet (Datenbank-Migration fehlt).');
      return;
    }
    setStatus(null);
    const source = await chooseAvatarSource();
    if (!source) return;
    setSavingAvatar(true);
    try {
      const image = await loadAvatarImage(source);
      if (image) setCropImage(image);
    } catch (err) {
      setStatus((err as Error).message);
    } finally {
      setSavingAvatar(false);
    }
  };

  const saveCrop = async (crop: CropRect) => {
    if (!session || !cropImage) return;
    const image = cropImage;
    setCropImage(null);
    setSavingAvatar(true);
    try {
      const avatar = await saveAvatarCrop(session.user.id, image, crop);
      setAvatar(avatar);
      setStatus('Profilbild gespeichert.');
    } catch (err) {
      setStatus((err as Error).message);
    } finally {
      setSavingAvatar(false);
    }
  };

  const hint = placement ? placementHint(placement) : null;
  const percentText = formatPercent(summary?.percent ?? 0);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: bottomInset + Spacing.three }} scrollIndicatorInsets={{ bottom: bottomInset }}>
        {/* Waagerechte Linie quer über die Seite, auf Höhe der Radar-Mitte */}
        <View pointerEvents="none" style={[styles.horizontalLine, { top: insets.top + LINE_Y - 1.5 }]} />

        <View style={[styles.hero, { paddingTop: insets.top + 10, minHeight: insets.top + 240 }]}>
          <View style={styles.summary}>
            <ThemedText style={styles.count}>
              {summary ? `${summary.rated} / ${summary.total.toLocaleString('de-DE')} Fällen` : '– / – Fällen'}
            </ThemedText>
            <ThemedText style={styles.percent}>{summary ? percentText : '–'}</ThemedText>
            <ThemedText style={styles.username} numberOfLines={2}>
              {rank.short} <ThemedText style={[styles.username, styles.usernameName]}>{profile?.displayName ?? '…'}</ThemedText>
            </ThemedText>
            <ThemedText style={styles.rankTitle}>{rank.title}</ThemedText>
            {profile?.memberNumber != null && (
              <ThemedText style={styles.memberNumber} accessibilityLabel={`Mitgliedsnummer ${formatMemberNumber(profile.memberNumber)}`}>
                {formatMemberNumber(profile.memberNumber)}
              </ThemedText>
            )}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={profile?.avatar ? 'Profilbild ändern' : 'Profilbild hinzufügen'}
            onPress={changeAvatar}
            style={[styles.radar, { top: insets.top }]}>
            <View style={[styles.ring, styles.ringOuter]} />
            <View style={[styles.ring, styles.ringInner, { backgroundColor: theme.menu }]} />
            {profile?.avatar ? (
              // Zweite weiße Kreislinie direkt um das Profilbild
              <View style={styles.avatarFrame}>
                <Image source={{ uri: profile.avatar }} style={styles.avatar} contentFit="cover" />
              </View>
            ) : (
              <View style={styles.core} />
            )}
            {/* Dritter, kleinster Kreis: umschließt die Iris wie im Tatort-Vorspann */}
            <View pointerEvents="none" style={[styles.ring, styles.ringIris]} />
            {savingAvatar && <ActivityIndicator style={styles.avatarSpinner} color={theme.text} />}
          </Pressable>
          {/* Senkrechte Linie durch die Radar-Mitte, endet am Menü */}
          <View pointerEvents="none" style={styles.verticalLine} />
        </View>

        {/* Post-it, das halb auf dem Menü klebt und den Jahresrückblick öffnet */}
        {wrapped && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Dein Wrapped ${wrapped.title} öffnen`}
            onPress={() => setWrappedOpen(true)}
            style={({ pressed }) => [styles.wrappedNote, pressed && styles.menuPressed]}>
            <Paper size={WRAPPED_WIDTH} height={WRAPPED_HEIGHT} color={paperColor(0)}>
              <ThemedText allowFontScaling={false} style={styles.wrappedText}>
                {`Dein Wrapped\n${wrapped.title}`}
              </ThemedText>
            </Paper>
          </Pressable>
        )}

        <View style={[styles.menu, { backgroundColor: theme.menu }]}>
          {MENU.map((key) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              onPress={() => setOpen(key)}
              style={({ pressed }) => [styles.menuButton, pressed && styles.menuPressed]}>
              {key === 'average' ? (
                <>
                  <ThemedText style={styles.menuText}>Durchschnitt</ThemedText>
                  <ThemedText style={styles.menuText}>{average == null ? '-' : formatScore(average)}</ThemedText>
                </>
              ) : (
                <ThemedText style={styles.menuText}>{RANKINGS[key].title}</ThemedText>
              )}
            </Pressable>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityHint="Anzeigename ändern oder abmelden"
          onPress={() => setProfileOpen(true)}
          style={({ pressed }) => [styles.logout, pressed && styles.menuPressed]}>
          <ThemedText type="smallBold">Profil</ThemedText>
        </Pressable>

        {(status || error) && (
          <ThemedText type="small" style={styles.status}>
            {status ?? error}
          </ThemedText>
        )}

        {/* Platz unter allen Nutzern nach gesehenen Fällen */}
        {placement !== undefined && (
          <View style={styles.placement} accessible>
            <ThemedText style={styles.placementTitle}>{placementTitle(placement)}</ThemedText>
            {hint && <ThemedText style={styles.placementHint}>{hint}</ThemedText>}
          </View>
        )}
      </ScrollView>

      {wrappedOpen && wrapped && (
        <WrappedModal wrapped={wrapped} displayName={profile?.displayName ?? ''} onClose={() => setWrappedOpen(false)} />
      )}
      <ProfileSheet
        visible={profileOpen}
        displayName={profile?.displayName ?? ''}
        email={session?.user.email ?? null}
        onSaveName={saveDisplayName}
        onSignOut={signOut}
        onClose={() => setProfileOpen(false)}
      />
      <IrisCropper image={cropImage} onCancel={() => setCropImage(null)} onConfirm={saveCrop} />
      <StatModal
        title={open == null ? null : open === 'average' ? 'Durchschnitt' : RANKINGS[open].title}
        entries={entries}
        empty={open == null || open === 'average' ? 'Noch keine Bewertungen.' : RANKINGS[open].empty}
        onClose={() => setOpen(null)}
        onOpenEpisode={(id) => {
          setOpen(null);
          router.push({ pathname: '/episode/[id]', params: { id: String(id) } });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  horizontalLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: '#ffffff',
    opacity: 0.95,
    zIndex: 1,
  },
  hero: {
    overflow: 'hidden',
    paddingLeft: 14,
    paddingBottom: 54,
  },
  summary: {
    zIndex: 3,
    maxWidth: 220,
  },
  count: {
    fontSize: 20,
    lineHeight: 24,
  },
  percent: {
    marginTop: 10,
    fontFamily: Fonts.black,
    fontSize: 25,
    lineHeight: 28,
  },
  username: {
    marginTop: 64,
    fontSize: 16,
    lineHeight: 20,
  },
  usernameName: {
    marginTop: 0,
    fontFamily: Fonts.black,
  },
  rankTitle: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 14,
  },
  memberNumber: {
    marginTop: 8,
    fontFamily: Fonts.black,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 2,
  },
  placement: {
    marginTop: Spacing.four,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
  },
  placementTitle: {
    fontFamily: Fonts.black,
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center',
  },
  placementHint: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 15,
    textAlign: 'center',
  },
  radar: {
    position: 'absolute',
    right: 0,
    width: RADAR,
    height: RADAR,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  ring: {
    position: 'absolute',
    borderWidth: 3,
    borderColor: '#ffffff',
    borderRadius: RING_OUTER / 2,
  },
  ringOuter: {
    width: RING_OUTER,
    height: RING_OUTER,
  },
  ringInner: {
    width: RING_INNER,
    height: RING_INNER,
    borderRadius: RING_INNER / 2,
  },
  ringIris: {
    width: RING_IRIS,
    height: RING_IRIS,
    borderRadius: RING_IRIS / 2,
  },
  core: {
    width: RING_INNER,
    height: RING_INNER,
    borderRadius: RING_INNER / 2,
    borderWidth: 3,
    borderColor: '#ffffff',
  },
  avatarFrame: {
    width: RING_INNER,
    height: RING_INNER,
    borderRadius: RING_INNER / 2,
    borderWidth: 3,
    borderColor: '#ffffff',
    overflow: 'hidden',
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  avatarSpinner: {
    position: 'absolute',
  },
  verticalLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: RADAR / 2 - 1.5,
    width: 3,
    backgroundColor: '#ffffff',
    opacity: 0.95,
    zIndex: 2,
  },
  wrappedNote: {
    alignSelf: 'flex-start',
    marginLeft: 30,
    marginTop: WRAPPED_OVERLAP - WRAPPED_HEIGHT,
    marginBottom: -WRAPPED_OVERLAP,
    transform: [{ rotate: '-5deg' }],
    zIndex: 4,
  },
  wrappedText: {
    marginTop: 5,
    fontFamily: Fonts.hand,
    fontSize: 22,
    lineHeight: 23,
    color: '#2b1745',
    textAlign: 'center',
  },
  menu: {
    width: '90%',
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 44,
    paddingVertical: 62,
    paddingHorizontal: 24,
    borderRadius: 24,
    zIndex: 3,
  },
  menuButton: {
    width: '46%',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
  },
  menuPressed: {
    opacity: 0.7,
  },
  menuText: {
    fontSize: 19,
    lineHeight: 22,
    textAlign: 'center',
  },
  logout: {
    alignSelf: 'center',
    marginTop: 22,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    borderRadius: 4,
  },
  status: {
    marginTop: Spacing.three,
    textAlign: 'center',
    paddingHorizontal: Spacing.four,
  },
});
