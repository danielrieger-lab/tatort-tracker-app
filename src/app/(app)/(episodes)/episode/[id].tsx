import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { FriendComments } from '@/components/friend-comments';
import { useFloatingTabBarInset } from '@/components/pwa-tab-bar';
import { CommentEditor, EpisodeRatingForm } from '@/components/rating/episode-rating-form';
import { SegmentedTabs } from '@/components/segmented-tabs';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useEpisode } from '@/hooks/use-catalog';
import { useEpisodeRating } from '@/hooks/use-episode-rating';
import { useTheme } from '@/hooks/use-theme';
import { fetchCast, formatDate, formatEpisodeNumber, wikipediaUrl } from '@/lib/catalog';
import { teamImage } from '@/lib/team-images';
import type { CastMember, EpisodeTeam } from '@/lib/types';

const TABS = [
  { key: 'rating', label: 'Bewertung' },
  { key: 'comments', label: 'Kommentare' },
  { key: 'infos', label: 'Infos' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

const TEAM_IMAGE_RATIO = 1600 / 1131;
/** Abstand zwischen Cursorzeile und Tastatur */
const KEYBOARD_GAP = 48;

export default function EpisodeDetailScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const episodeId = Number(id);
  const bottomInset = useFloatingTabBarInset();
  const episode = useEpisode(episodeId);
  // Bewertung und Kommentar teilen sich Zustand und Speichern – Reiterwechsel verliert nichts.
  const ratingState = useEpisodeRating(episodeId);
  const [tab, setTab] = useState<TabKey>('rating');
  const [cast, setCast] = useState<CastMember[] | null>(null);
  const [castError, setCastError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchCast(episodeId)
      .then((result) => active && setCast(result))
      .catch((error: Error) => active && setCastError(error.message));
    return () => {
      active = false;
    };
  }, [episodeId]);

  if (!episode) {
    return (
      <ThemedView type="sheet" style={styles.center}>
        <ActivityIndicator color={theme.text} />
      </ThemedView>
    );
  }

  const airLine = [formatDate(episode.airDate), episode.broadcaster].filter(Boolean).join(' · ');

  return (
    <ThemedView type="sheet" style={styles.container}>
      <Stack.Screen
        options={{
          title: `Folge ${formatEpisodeNumber(episode)}`,
          headerStyle: { backgroundColor: theme.sheet },
          contentStyle: { backgroundColor: theme.sheet },
        }}
      />
      {/* hält das aktive Textfeld beim Tippen über der Tastatur (iOS und Android) */}
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        bottomOffset={KEYBOARD_GAP}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        scrollIndicatorInsets={{ bottom: bottomInset }}
        contentContainerStyle={[styles.content, { paddingBottom: bottomInset + Spacing.four }]}>
        {/* Kopf: Ausstrahlung, Titel, Teambild */}
        <View style={styles.header}>
          {airLine.length > 0 && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.airLine}>
              {airLine}
            </ThemedText>
          )}
          <ThemedText type="subtitle">{episode.title}</ThemedText>
          {episode.orfExclusive && (
            <ThemedText type="small" themeColor="textSecondary">
              ORF-eigene Produktion, nur in Österreich erstausgestrahlt
            </ThemedText>
          )}
        </View>

        {episode.teams.map((entry) => (
          <TeamPicture key={entry.team} entry={entry} />
        ))}

        <SegmentedTabs tabs={TABS} value={tab} onChange={setTab} />

        {tab === 'rating' && (
          <Card>
            <EpisodeRatingForm state={ratingState} cast={cast ?? []} />
          </Card>
        )}

        {tab === 'comments' && (
          <>
            <Card>
              <CommentEditor state={ratingState} />
            </Card>
            <Section title="Kommentare von Freunden">
              <FriendComments episodeId={episode.id} />
            </Section>
          </>
        )}

        {tab === 'infos' && (
          <>
            {episode.notes && (
              <Section title="Besonderheiten">
                <ThemedText>{episode.notes}</ThemedText>
              </Section>
            )}

            <Section title="Besetzung">
              {castError ? (
                <ThemedText themeColor="textSecondary">Besetzung konnte nicht geladen werden.</ThemedText>
              ) : !cast ? (
                <ActivityIndicator color={theme.text} />
              ) : cast.length === 0 ? (
                <ThemedText themeColor="textSecondary">Keine Angaben.</ThemedText>
              ) : (
                cast.map((member) => (
                  <View key={member.position} style={styles.castRow}>
                    <ThemedText style={styles.castRole}>{member.role}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.castActor}>
                      {member.actor}
                    </ThemedText>
                  </View>
                ))
              )}
            </Section>

            <View style={styles.source}>
              <ThemedText type="small" themeColor="textSecondary">
                Quelle: Wikipedia, Lizenz CC BY-SA 4.0
              </ThemedText>
              {episode.wikipediaTitle && (
                <Pressable
                  accessibilityRole="link"
                  onPress={() => WebBrowser.openBrowserAsync(wikipediaUrl(episode.wikipediaTitle!))}>
                  <ThemedText type="smallBold" themeColor="text" style={styles.link}>
                    Artikel auf Wikipedia öffnen
                  </ThemedText>
                </Pressable>
              )}
            </View>
          </>
        )}
      </KeyboardAwareScrollView>
    </ThemedView>
  );
}

/** Bild des ermittelnden Teams; ohne Bild eine Karte mit dem Teamnamen. */
function TeamPicture({ entry }: { entry: EpisodeTeam }) {
  const theme = useTheme();
  const source = teamImage(entry.team);
  const caption = [entry.team, entry.city].filter(Boolean).join(' · ');

  if (source == null) {
    return (
      <Card>
        <ThemedText style={styles.teamName}>{entry.team}</ThemedText>
        {entry.city && (
          <ThemedText type="small" themeColor="textSecondary">
            {entry.city}
          </ThemedText>
        )}
      </Card>
    );
  }
  return (
    <View style={styles.teamPicture} accessible accessibilityLabel={`Team: ${caption}`}>
      <Image source={source} style={[styles.teamImage, { borderColor: theme.cardBorder }]} contentFit="cover" />
      <ThemedText type="small" themeColor="textSecondary" style={styles.teamCaption}>
        {caption}
      </ThemedText>
    </View>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.cardBorder }]}>
      {children}
    </ThemedView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
        {title.toUpperCase()}
      </ThemedText>
      <Card>{children}</Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    gap: Spacing.one,
  },
  airLine: {
    letterSpacing: 0.3,
  },
  teamPicture: {
    gap: Spacing.one,
  },
  teamImage: {
    width: '100%',
    aspectRatio: TEAM_IMAGE_RATIO,
    borderRadius: 10,
    borderWidth: 1,
  },
  teamCaption: {
    textAlign: 'center',
  },
  teamName: {
    fontFamily: Fonts.black,
    fontSize: 16,
  },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  section: {
    gap: Spacing.two,
  },
  sectionTitle: {
    paddingHorizontal: Spacing.one,
    letterSpacing: 0.5,
  },
  castRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  castRole: {
    flex: 1,
  },
  castActor: {
    flex: 1,
    textAlign: 'right',
  },
  link: {
    textDecorationLine: 'underline',
  },
  source: {
    gap: Spacing.one,
    alignItems: 'center',
  },
});
