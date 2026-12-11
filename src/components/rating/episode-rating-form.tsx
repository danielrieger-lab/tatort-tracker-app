import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { CharacterField } from '@/components/rating/character-field';
import { FirstSeenField } from '@/components/rating/first-seen-field';
import { OverallRating, RatingIcons } from '@/components/rating/rating-icons';
import { WatchCountStepper } from '@/components/rating/watch-count-stepper';
import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { minimumWatchCount, overallOf, RATING_CATEGORIES, type useEpisodeRating } from '@/hooks/use-episode-rating';
import { useTheme } from '@/hooks/use-theme';
import type { CastMember } from '@/lib/types';

export type EpisodeRatingState = ReturnType<typeof useEpisodeRating>;

type Props = {
  state: EpisodeRatingState;
  cast: CastMember[];
};

/** Reiter "Bewertung": Bewertungsmatrix (Zustand und Speichern liegen auf der Folgenseite). */
export function EpisodeRatingForm({ state, cast }: Props) {
  const theme = useTheme();
  const { rating, update, privateNote, setPrivateNote, isLoading, loadError, status, retry } = state;

  if (isLoading) {
    return <ActivityIndicator color={theme.text} />;
  }
  if (loadError) {
    return (
      <ThemedText themeColor="danger">Deine Bewertung konnte nicht geladen werden: {loadError}</ThemedText>
    );
  }

  return (
    <View style={styles.form}>
      <View style={styles.row}>
        <ThemedText style={styles.label}>zuerst gesehen</ThemedText>
        <FirstSeenField value={rating.firstSeen} onChange={(firstSeen) => update({ firstSeen })} />
      </View>
      <View style={styles.row}>
        <ThemedText style={styles.label}>gesehen</ThemedText>
        <WatchCountStepper
          value={rating.watchCount}
          minimum={minimumWatchCount(rating)}
          onChange={(watchCount) => update({ watchCount })}
        />
      </View>
      {rating.watchCount > 1 && (
        <View style={styles.row}>
          <ThemedText style={styles.label}>zuletzt gesehen</ThemedText>
          <FirstSeenField label="Zuletzt gesehen" value={rating.lastSeen} onChange={(lastSeen) => update({ lastSeen })} />
        </View>
      )}

      <Divider />
      <OverallRating value={overallOf(rating)} />
      {RATING_CATEGORIES.map(({ key, label }) => (
        <RatingIcons
          key={key}
          category={key}
          label={label}
          value={rating[key]}
          onChange={(value) => update({ [key]: value })}
        />
      ))}

      <Divider />
      <RatingIcons
        category="scariness"
        label="gruselig (Kissenfaktor)"
        value={rating.scariness}
        onChange={(scariness) => update({ scariness })}
      />

      <Divider />
      <CharacterField
        label="most loved Charakter"
        value={rating.favoriteCharacter}
        cast={cast}
        onChange={(favoriteCharacter) => update({ favoriteCharacter })}
      />
      <CharacterField
        label="most hated Charakter"
        value={rating.hatedCharacter}
        cast={cast}
        onChange={(hatedCharacter) => update({ hatedCharacter })}
      />

      <Divider />
      <View style={styles.noteBlock}>
        <ThemedText style={styles.noteTitle}>Private Notizen</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Nur für dich sichtbar
        </ThemedText>
        <TextInput
          value={privateNote}
          onChangeText={setPrivateNote}
          multiline
          placeholder="Notiz eingeben"
          placeholderTextColor={theme.textSecondary}
          maxLength={5000}
          accessibilityLabel="Private Notizen"
          style={[styles.note, { backgroundColor: theme.input, borderColor: theme.inputBorder, color: theme.text }]}
        />
      </View>


      <SaveStatusLine status={status} onRetry={retry} />
    </View>
  );
}

function Divider() {
  const theme = useTheme();
  return <View style={[styles.divider, { backgroundColor: theme.backgroundSelected }]} />;
}

/** Reiter "Kommentare": eigener Kommentar, für Freunde sichtbar. */
export function CommentEditor({ state }: { state: EpisodeRatingState }) {
  const theme = useTheme();
  const { note, setNote, isLoading, loadError, status, retry } = state;

  if (isLoading) return <ActivityIndicator color={theme.text} />;
  if (loadError) {
    return <ThemedText themeColor="danger">Dein Kommentar konnte nicht geladen werden: {loadError}</ThemedText>;
  }
  return (
    <View style={styles.noteBlock}>
      <ThemedText style={styles.noteTitle}>Dein Kommentar</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Für deine Freunde sichtbar
      </ThemedText>
      <TextInput
        value={note}
        onChangeText={setNote}
        multiline
        placeholder="Kommentar eingeben"
        placeholderTextColor={theme.textSecondary}
        maxLength={5000}
        style={[styles.note, { backgroundColor: theme.input, borderColor: theme.inputBorder, color: theme.text }]}
      />
      <SaveStatusLine status={status} onRetry={retry} />
    </View>
  );
}

function SaveStatusLine({ status, onRetry }: { status: string; onRetry: () => void }) {
  if (status === 'error') {
    return (
      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.status}>
        <ThemedText type="small" themeColor="danger">
          Speichern fehlgeschlagen – erneut versuchen
        </ThemedText>
      </Pressable>
    );
  }
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.status}>
      {status === 'saving' ? 'Speichert …' : status === 'saved' ? 'Gespeichert' : ' '}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    minHeight: 44,
  },
  label: {
    flex: 1,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: Spacing.two,
  },
  noteBlock: {
    gap: Spacing.one,
  },
  noteTitle: {
    fontFamily: Fonts.black,
  },
  note: {
    fontFamily: Fonts.light,
    minHeight: 120,
    borderWidth: 1,
    borderRadius: 4,
    padding: Spacing.three,
    fontSize: 16,
    textAlignVertical: 'top',
    marginTop: Spacing.one,
  },
  status: {
    textAlign: 'right',
    alignSelf: 'flex-end',
    paddingTop: Spacing.two,
  },
});
