import { Image } from 'expo-image';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { formatScore, type RankingEntry } from '@/lib/statistics';
import { useTeamImage } from '@/lib/team-images';

type Props = {
  title: string | null;
  entries: RankingEntry[];
  empty: string;
  onClose: () => void;
  onOpenEpisode: (episodeId: number) => void;
};

const TEAM_IMAGE_RATIO = 1600 / 1131;

/** Lila Dialog der PWA mit den Top 5; Teams als großes Bild mit Platz und Wertung darüber. */
export function StatModal({ title, entries, empty, onClose, onOpenEpisode }: Props) {
  const { height } = useWindowDimensions();

  return (
    <Modal visible={title != null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Schließen" />
        <View style={[styles.dialog, { maxHeight: height * 0.9 }]} accessibilityViewIsModal>
          <View style={styles.header}>
            <ThemedText style={styles.title}>{title}</ThemedText>
            <Pressable accessibilityRole="button" accessibilityLabel="Schließen" hitSlop={10} onPress={onClose}>
              <ThemedText style={styles.close}>×</ThemedText>
            </Pressable>
          </View>
          <ScrollView style={styles.list}>
            {entries.length === 0 && (
              <ThemedText themeColor="textSecondary" style={styles.empty}>
                {empty}
              </ThemedText>
            )}
            {entries.map((entry, index) =>
              entry.team != null ? (
                <TeamRow key={entry.key} entry={entry} position={index + 1} />
              ) : (
                <Pressable
                  key={entry.key}
                  disabled={entry.episodeId == null}
                  accessibilityRole={entry.episodeId != null ? 'button' : undefined}
                  onPress={() => entry.episodeId != null && onOpenEpisode(entry.episodeId)}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                  <ThemedText themeColor="textSecondary" style={styles.rowText}>
                    {index + 1}. {entry.title}
                  </ThemedText>
                  <ThemedText type="smallBold">{formatScore(entry.score)}</ThemedText>
                </Pressable>
              )
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function TeamRow({ entry, position }: { entry: RankingEntry; position: number }) {
  const source = useTeamImage(entry.team);
  return (
    <View
      style={[styles.row, styles.teamRow]}
      accessible
      accessibilityLabel={`${position}. Platz: ${entry.title}, ${formatScore(entry.score)}`}>
      <View style={styles.teamMeta}>
        <ThemedText type="smallBold">{position}. Platz</ThemedText>
        <ThemedText type="smallBold">{formatScore(entry.score)}</ThemedText>
      </View>
      {source != null ? (
        <Image source={source} style={styles.teamImage} contentFit="contain" />
      ) : (
        <ThemedText themeColor="textSecondary" style={styles.teamName}>
          {entry.title}
          {entry.detail ? ` · ${entry.detail}` : ''}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.two,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
  },
  dialog: {
    width: '100%',
    maxWidth: 920,
    alignSelf: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    backgroundColor: 'rgba(53, 24, 90, 0.98)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  title: {
    fontFamily: Fonts.black,
    fontSize: 21,
    lineHeight: 26,
    flex: 1,
  },
  close: {
    fontSize: 32,
    lineHeight: 36,
  },
  list: {
    marginTop: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.2)',
  },
  pressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  rowText: {
    flex: 1,
    fontSize: 15,
  },
  teamRow: {
    flexDirection: 'column',
    alignItems: 'center',
  },
  teamMeta: {
    width: '90%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  teamImage: {
    width: '90%',
    aspectRatio: TEAM_IMAGE_RATIO,
    borderRadius: 7,
  },
  teamName: {
    width: '90%',
    fontSize: 16,
  },
  empty: {
    paddingVertical: Spacing.four,
    textAlign: 'center',
  },
});
