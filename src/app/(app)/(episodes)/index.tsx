import { router } from 'expo-router';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EpisodeRow } from '@/components/episode-row';
import { FilterChips } from '@/components/filter-chips';
import { useFloatingTabBarInset } from '@/components/pwa-tab-bar';
import { SearchField } from '@/components/search-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useCatalog } from '@/hooks/use-catalog';
import { useMyRatings } from '@/hooks/use-my-ratings';
import { useTheme } from '@/hooks/use-theme';
import { CASE_FILTERS, matchesCaseFilter, type CaseFilter } from '@/lib/case-filter';
import { normalizeSearch, searchableText, todayIso } from '@/lib/catalog';
import type { Episode } from '@/lib/types';

/** Platzhalter in der Liste für die Suchleiste, die beim Scrollen oben haften bleibt. */
const SEARCH_ITEM = 'search' as const;
type ListItem = typeof SEARCH_ITEM | Episode;

export default function EpisodesScreen() {
  const theme = useTheme();
  const { episodes, error, isRefreshing, refresh } = useCatalog();
  const { ratings, reload: reloadRatings } = useMyRatings();
  const [query, setQuery] = useState('');
  const [caseFilter, setCaseFilter] = useState<CaseFilter | null>(null);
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
    return index
      .filter(
        ({ episode, text }) =>
          terms.every((term) => text.includes(term)) &&
          (caseFilter === null || matchesCaseFilter(caseFilter, ratings.get(episode.id), today))
      )
      .map((entry) => entry.episode);
  }, [index, deferredQuery, caseFilter, ratings, today]);

  const openEpisode = useCallback((episode: Episode) => {
    router.push({ pathname: '/episode/[id]', params: { id: String(episode.id) } });
  }, []);

  const onRefresh = useCallback(async () => {
    await Promise.all([refresh(), reloadRatings()]);
  }, [refresh, reloadRatings]);

  const listData = useMemo<ListItem[]>(() => [SEARCH_ITEM, ...filtered], [filtered]);

  const searchField = <SearchField value={query} onChangeText={setQuery} placeholder="Nummer, Titel, Jahr, Team, Stadt" />;

  // Kopf mit App-Titel: scrollt mit der Liste weg
  const titleHeader = (
    <View style={styles.titleHeader}>
      <ThemedText style={styles.eyebrow}>Alle Fälle</ThemedText>
      <ThemedText style={styles.appTitle}>Tatort Tracker</ThemedText>
    </View>
  );

  if (!episodes) {
    return (
      <ThemedView style={[styles.container, { paddingTop: insets.top }]}>
        {titleHeader}
        <View style={styles.searchBar}>{searchField}</View>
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
      {/* Statusleisten-Bereich: verdeckt den wegscrollenden Titel */}
      <View style={[styles.statusBarCover, { height: insets.top, backgroundColor: theme.background }]} />
      <FlatList<ListItem>
        data={listData}
        keyExtractor={(item) => (item === SEARCH_ITEM ? SEARCH_ITEM : String(item.id))}
        ListHeaderComponent={titleHeader}
        // Index 0 ist der Titel-Kopf, Index 1 die Suchleiste
        stickyHeaderIndices={[1]}
        renderItem={({ item }) =>
          item === SEARCH_ITEM ? (
            <View style={[styles.searchBar, { backgroundColor: theme.background }]}>
              {searchField}
              <FilterChips options={CASE_FILTERS} value={caseFilter} onChange={setCaseFilter} />
              <ThemedText type="small" themeColor="textSecondary" style={styles.count}>
                {filtered.length === episodes.length
                  ? `${episodes.length.toLocaleString('de-DE')} Folgen`
                  : `${filtered.length.toLocaleString('de-DE')} von ${episodes.length.toLocaleString('de-DE')} Folgen`}
              </ThemedText>
              {filtered.length === 0 && (
                <ThemedText themeColor="textSecondary" style={styles.centerText}>
                  Keine Folge gefunden.
                </ThemedText>
              )}
            </View>
          ) : (
            <EpisodeRow
              episode={item}
              rating={ratings.get(item.id)}
              isUpcoming={item.airDate != null && item.airDate > today}
              onPress={openEpisode}
            />
          )
        }
        ItemSeparatorComponent={({ leadingItem }: { leadingItem: ListItem }) =>
          leadingItem === SEARCH_ITEM ? null : <View style={styles.separator} />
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
    paddingHorizontal: Spacing.one,
    paddingTop: Spacing.two,
  },
  statusBarCover: {
    zIndex: 2,
  },
  titleHeader: {
    paddingHorizontal: 20,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    gap: Spacing.one,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  eyebrow: {
    fontFamily: Fonts.black,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  appTitle: {
    fontFamily: Fonts.black,
    fontSize: 40,
    lineHeight: 44,
  },
  separator: {
    height: 12,
  },
  searchBar: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
