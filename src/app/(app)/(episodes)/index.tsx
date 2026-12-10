import { router } from 'expo-router';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EpisodeRow } from '@/components/episode-row';
import { useFloatingTabBarInset } from '@/components/pwa-tab-bar';
import { SearchField } from '@/components/search-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useCatalog } from '@/hooks/use-catalog';
import { useMyRatings } from '@/hooks/use-my-ratings';
import { useTheme } from '@/hooks/use-theme';
import { normalizeSearch, searchableText, todayIso } from '@/lib/catalog';
import type { Episode } from '@/lib/types';

export default function EpisodesScreen() {
  const theme = useTheme();
  const { episodes, error, isRefreshing, refresh } = useCatalog();
  const { ratings, reload: reloadRatings } = useMyRatings();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const today = todayIso();
  const insets = useSafeAreaInsets();
  const bottomInset = useFloatingTabBarInset();

  const index = useMemo(
    () => (episodes ?? []).map((episode) => ({ episode, text: searchableText(episode) })),
    [episodes]
  );

  const filtered = useMemo(() => {
    const terms = normalizeSearch(deferredQuery).split(' ').filter(Boolean);
    if (terms.length === 0) return index.map((entry) => entry.episode);
    return index
      .filter((entry) => terms.every((term) => entry.text.includes(term)))
      .map((entry) => entry.episode);
  }, [index, deferredQuery]);

  const openEpisode = useCallback((episode: Episode) => {
    router.push({ pathname: '/episode/[id]', params: { id: String(episode.id) } });
  }, []);

  const onRefresh = useCallback(async () => {
    await Promise.all([refresh(), reloadRatings()]);
  }, [refresh, reloadRatings]);

  // Suchfeld ganz oben, bleibt beim Scrollen stehen
  const searchBar = (
    <View style={[styles.searchBar, { paddingTop: insets.top + Spacing.two }]}>
      <SearchField value={query} onChangeText={setQuery} placeholder="Nummer, Titel, Jahr, Team, Stadt" />
    </View>
  );

  if (!episodes) {
    return (
      <ThemedView style={styles.container}>
        {searchBar}
        <View style={styles.center}>
        {error ? (
          <>
            <ThemedText themeColor="textSecondary" style={styles.centerText}>
              Die Folgen konnten nicht geladen werden.{'\n'}
              {error}
            </ThemedText>
            <Pressable accessibilityRole="button" onPress={refresh} style={styles.retry}>
              <ThemedText type="smallBold" themeColor="text">
                Erneut versuchen
              </ThemedText>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator color={theme.text} />
        )}
        </View>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      {searchBar}
      <FlatList
        data={filtered}
        keyExtractor={(episode) => String(episode.id)}
        renderItem={({ item }) => (
          <EpisodeRow
            episode={item}
            rating={ratings.get(item.id)}
            isUpcoming={item.airDate != null && item.airDate > today}
            onPress={openEpisode}
          />
        )}
        ItemSeparatorComponent={() => (
          <View style={styles.separator} />
        )}
        ListHeaderComponent={
          <ThemedText type="small" themeColor="textSecondary" style={styles.count}>
            {filtered.length === episodes.length
              ? `${episodes.length.toLocaleString('de-DE')} Folgen`
              : `${filtered.length.toLocaleString('de-DE')} von ${episodes.length.toLocaleString('de-DE')} Folgen`}
          </ThemedText>
        }
        ListEmptyComponent={
          <ThemedText themeColor="textSecondary" style={styles.centerText}>
            Keine Folge gefunden.
          </ThemedText>
        }
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: bottomInset + Spacing.three }}
        scrollIndicatorInsets={{ bottom: bottomInset }}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        initialNumToRender={15}
        windowSize={11}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={theme.text} />
        }
      />
    </ThemedView>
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
    padding: Spacing.four,
    gap: Spacing.three,
  },
  centerText: {
    textAlign: 'center',
    padding: Spacing.four,
  },
  retry: {
    padding: Spacing.two,
  },
  count: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  separator: {
    height: 12,
  },
  searchBar: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
