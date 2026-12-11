import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { citySummary, formatDate, formatEpisodeNumber, teamSummary } from '@/lib/catalog';
import type { Episode, MyRating } from '@/lib/types';

export const EPISODE_ROW_HEIGHT = 72;

type Props = {
  episode: Episode;
  rating: MyRating | undefined;
  isUpcoming: boolean;
  onPress: (episode: Episode) => void;
};

export const EpisodeRow = memo(function EpisodeRow({ episode, rating, isUpcoming, onPress }: Props) {
  const theme = useTheme();
  const meta = [formatDate(episode.airDate), teamSummary(episode), citySummary(episode)]
    .filter(Boolean)
    .join(' · ');
  const watched = (rating?.watchCount ?? 0) > 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Folge ${formatEpisodeNumber(episode)}: ${episode.title}${watched ? ', gesehen' : ', noch nicht gesehen'}`}
      onPress={() => onPress(episode)}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? theme.backgroundSelected : watched ? theme.viewed : theme.unrated,
          borderColor: watched ? theme.viewedBorder : theme.unratedBorder,
        },
      ]}>
      <View style={[styles.number, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        <ThemedText type="smallBold" numberOfLines={1} adjustsFontSizeToFit>
          {formatEpisodeNumber(episode)}
        </ThemedText>
      </View>

      <View style={styles.text}>
        <ThemedText type="smallBold" numberOfLines={1} style={styles.title}>
          {episode.title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {isUpcoming ? `Demnächst · ${meta}` : meta}
        </ThemedText>
      </View>

      <View style={styles.status}>
        {rating?.overall != null ? (
          <ThemedText type="smallBold" themeColor="text">
            {rating.overall.toFixed(1)}
          </ThemedText>
        ) : watched ? (
          <ThemedText type="smallBold" themeColor="text" accessibilityLabel="gesehen">
            ✓
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    height: EPISODE_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: Spacing.three,
    paddingHorizontal: 12,
    gap: 12,
    borderWidth: 1,
    borderRadius: 10,
  },
  number: {
    width: 52,
    height: 40,
    borderRadius: Spacing.two,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.one,
  },
  text: {
    flex: 1,
    gap: Spacing.half,
  },
  title: {
    fontSize: 16,
  },
  status: {
    width: 32,
    alignItems: 'flex-end',
  },
});
