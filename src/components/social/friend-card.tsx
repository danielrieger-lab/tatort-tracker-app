import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { TatortRings } from '@/components/profile/tatort-rings';
import { ThemedText } from '@/components/themed-text';
import { formatMemberNumber } from '@/constants/avatar';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatEpisodeNumber } from '@/lib/catalog';
import type { SharedHighlights } from '@/lib/shared-highlights';
import { formatScore } from '@/lib/statistics';
import { teamImage } from '@/lib/team-images';

type Props = {
  width: number;
  displayName: string;
  avatar: string | null;
  memberNumber: number | null;
  rank: { short: string; title: string };
  highlights: SharedHighlights;
};

const ASPECT = 1.7; // Visitenkarte (85 × 50 mm)
const FLIP_MS = 450;

/**
 * Visitenkarte eines Freundes. Vorderseite wie die Profilseite (Tatort-Kreise, Rang,
 * Mitgliedsnummer); antippen dreht die Karte um. Rückseite: gemeinsame Lieblingsfolge,
 * gemeinsames Lieblingsteam und die Stadt mit den meisten gemeinsam gesehenen Folgen.
 */
export function FriendCard({ width, displayName, avatar, memberNumber, rank, highlights }: Props) {
  const theme = useTheme();
  const height = Math.round(width / ASPECT);
  const flipped = useSharedValue(0);
  const member = formatMemberNumber(memberNumber);

  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1000 }, { rotateY: `${interpolate(flipped.get(), [0, 1], [0, 180])}deg` }],
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1000 }, { rotateY: `${interpolate(flipped.get(), [0, 1], [180, 360])}deg` }],
  }));

  const toggle = () => {
    flipped.set(withTiming(flipped.get() > 0.5 ? 0 : 1, { duration: FLIP_MS }));
  };

  const faceStyle = [styles.face, { width, height, backgroundColor: theme.background }];

  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={`${rank.short} ${displayName}, ${rank.title}${member ? `, Mitgliedsnummer ${member}` : ''}`}
      accessibilityHint="Dreht die Karte um und zeigt eure Gemeinsamkeiten"
      style={{ width, height }}>
      <Animated.View style={[faceStyle, frontStyle]}>
        <Front width={width} height={height} displayName={displayName} avatar={avatar} member={member} rank={rank} />
      </Animated.View>
      <Animated.View style={[faceStyle, styles.back, backStyle]}>
        <Back highlights={highlights} />
      </Animated.View>
    </Pressable>
  );
}

function Front({
  width,
  height,
  displayName,
  avatar,
  member,
  rank,
}: {
  width: number;
  height: number;
  displayName: string;
  avatar: string | null;
  member: string | null;
  rank: { short: string; title: string };
}) {
  const theme = useTheme();
  const ringSize = Math.round(height * 0.78);
  const ringRight = Math.round(height * 0.08);
  const centerX = width - ringRight - ringSize / 2;
  const centerY = height / 2;
  const textWidth = centerX - ringSize / 2 - 20;

  return (
    <>
      {/* Fadenkreuz durch die Kreismitte */}
      <View style={[styles.lineHorizontal, { top: centerY - 1 }]} />
      <View style={[styles.lineVertical, { left: centerX - 1 }]} />
      <View style={{ position: 'absolute', left: centerX - ringSize / 2, top: centerY - ringSize / 2 }}>
        <TatortRings size={ringSize} avatar={avatar} fill={theme.menu} lineWidth={2} />
      </View>

      {/* unterhalb des Strichs: Rang, Name, Mitgliedsnummer */}
      <View style={[styles.bottom, { width: textWidth, top: centerY + 8 }]}>
        <ThemedText style={styles.name} numberOfLines={1}>
          {rank.short} <ThemedText style={[styles.name, styles.nameStrong]}>{displayName}</ThemedText>
        </ThemedText>
        <ThemedText style={styles.rankTitle} numberOfLines={2}>
          {rank.title}
        </ThemedText>
        {member && <ThemedText style={styles.member}>{member}</ThemedText>}
      </View>
    </>
  );
}

function Back({ highlights }: { highlights: SharedHighlights }) {
  const { episode, team, city } = highlights;
  const image = team ? teamImage(team.name) : null;

  return (
    <View style={styles.columns}>
      <Column label="Folge">
        {episode ? (
          <>
            <ThemedText style={styles.value} numberOfLines={3}>
              {episode.episode.title}
            </ThemedText>
            <ThemedText style={styles.detail}>
              Nr. {formatEpisodeNumber(episode.episode)} · Ø {formatScore(episode.score)}
            </ThemedText>
          </>
        ) : (
          <Empty />
        )}
      </Column>
      <View style={styles.divider} />
      <Column label="Team">
        {team ? (
          <>
            {image != null && <Image source={image} style={styles.teamImage} contentFit="cover" />}
            <ThemedText style={styles.value} numberOfLines={image != null ? 2 : 3}>
              {team.name}
            </ThemedText>
            <ThemedText style={styles.detail}>Ø {formatScore(team.score)}</ThemedText>
          </>
        ) : (
          <Empty />
        )}
      </Column>
      <View style={styles.divider} />
      <Column label="Stadt">
        {city ? (
          <>
            <ThemedText style={styles.value} numberOfLines={3}>
              {city.name}
            </ThemedText>
            <ThemedText style={styles.detail}>
              {city.episodes} {city.episodes === 1 ? 'Folge' : 'Folgen'} gemeinsam
            </ThemedText>
          </>
        ) : (
          <Empty />
        )}
      </Column>
    </View>
  );
}

function Column({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.column}>
      <ThemedText style={styles.label}>{label}</ThemedText>
      {children}
    </View>
  );
}

function Empty() {
  return <ThemedText style={styles.detail}>Noch nichts gemeinsam</ThemedText>;
}

const styles = StyleSheet.create({
  face: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    overflow: 'hidden',
    backfaceVisibility: 'hidden',
  },
  back: {
    padding: 14,
  },
  lineHorizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: '#ffffff',
    opacity: 0.95,
  },
  lineVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#ffffff',
    opacity: 0.95,
  },
  bottom: {
    position: 'absolute',
    left: 16,
    gap: 3,
  },
  name: {
    fontSize: 15,
    lineHeight: 19,
  },
  nameStrong: {
    fontFamily: Fonts.black,
  },
  rankTitle: {
    fontSize: 11,
    lineHeight: 14,
  },
  member: {
    marginTop: 4,
    fontFamily: Fonts.black,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 2,
  },
  columns: {
    flex: 1,
    flexDirection: 'row',
  },
  column: {
    flex: 1,
    gap: 4,
    paddingHorizontal: 6,
  },
  divider: {
    width: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  label: {
    fontFamily: Fonts.black,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  value: {
    fontFamily: Fonts.black,
    fontSize: 13,
    lineHeight: 16,
  },
  detail: {
    fontSize: 11,
    lineHeight: 14,
    opacity: 0.85,
  },
  teamImage: {
    width: '100%',
    aspectRatio: 1600 / 1131,
    borderRadius: 6,
  },
});
