import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { normalizeSearch } from '@/lib/catalog';
import type { CastMember } from '@/lib/types';

type Props = {
  label: string;
  value: string | null;
  cast: CastMember[];
  onChange: (value: string | null) => void;
};

/** Auswahl einer Figur aus der Besetzung; freie Eingabe ist wie in der PWA ebenfalls möglich. */
export function CharacterField({ label, value, cast, onChange }: Props) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.row}>
      <ThemedText style={styles.label}>{label}</ThemedText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ?? 'keine Auswahl'}, ändern`}
        onPress={() => setOpen(true)}
        style={[styles.value, { backgroundColor: theme.backgroundElement, borderColor: theme.cardBorder }]}>
        <ThemedText type="small" themeColor={value ? 'text' : 'textSecondary'} numberOfLines={1}>
          {value ?? 'keine Auswahl'}
        </ThemedText>
      </Pressable>
      <CharacterPicker
        visible={open}
        title={label}
        value={value}
        cast={cast}
        onClose={() => setOpen(false)}
        onSelect={(next) => {
          onChange(next);
          setOpen(false);
        }}
      />
    </View>
  );
}

type PickerProps = {
  visible: boolean;
  title: string;
  value: string | null;
  cast: CastMember[];
  onClose: () => void;
  onSelect: (value: string | null) => void;
};

function CharacterPicker({ visible, title, value, cast, onClose, onSelect }: PickerProps) {
  const theme = useTheme();
  const [query, setQuery] = useState('');

  const roles = useMemo(() => {
    const unique = new Map<string, CastMember>();
    for (const member of cast) if (!unique.has(member.role)) unique.set(member.role, member);
    return [...unique.values()];
  }, [cast]);

  const filtered = useMemo(() => {
    const term = normalizeSearch(query);
    if (!term) return roles;
    return roles.filter((member) => normalizeSearch(`${member.role} ${member.actor}`).includes(term));
  }, [roles, query]);

  const freeText = query.trim();
  const showFreeText = freeText.length > 0 && !roles.some((member) => member.role === freeText);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose} onShow={() => setQuery('')}>
      <ThemedView type="sheet" style={styles.sheet}>
        <SafeAreaView style={styles.sheetInner} edges={['top', 'bottom']}>
          <View style={styles.sheetHeader}>
            <ThemedText type="smallBold" style={styles.sheetTitle}>
              {title}
            </ThemedText>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={onClose}>
              <ThemedText type="smallBold" themeColor="text">
                Fertig
              </ThemedText>
            </Pressable>
          </View>

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Rolle oder Schauspieler suchen, oder frei eingeben"
            placeholderTextColor={theme.textSecondary}
            autoCorrect={false}
            style={[styles.search, { backgroundColor: theme.input, borderColor: theme.inputBorder, color: theme.text }]}
          />

          <FlatList
            data={filtered}
            keyExtractor={(member) => member.role}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <>
                {showFreeText && (
                  <Option label={`„${freeText}“ übernehmen`} accent onPress={() => onSelect(freeText)} />
                )}
                {value && <Option label="Auswahl entfernen" danger onPress={() => onSelect(null)} />}
              </>
            }
            renderItem={({ item }) => (
              <Option
                label={item.role}
                detail={item.actor}
                selected={item.role === value}
                onPress={() => onSelect(item.role)}
              />
            )}
            ListEmptyComponent={
              !showFreeText ? (
                <ThemedText themeColor="textSecondary" style={styles.empty}>
                  Keine Besetzung vorhanden.
                </ThemedText>
              ) : undefined
            }
          />
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

type OptionProps = {
  label: string;
  detail?: string;
  selected?: boolean;
  accent?: boolean;
  danger?: boolean;
  onPress: () => void;
};

function Option({ label, detail, selected, accent, danger, onPress }: OptionProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        { borderBottomColor: theme.backgroundSelected },
        pressed && { backgroundColor: theme.backgroundSelected },
      ]}>
      <View style={styles.optionText}>
        <ThemedText themeColor={danger ? 'danger' : accent ? 'accent' : 'text'}>{label}</ThemedText>
        {detail && (
          <ThemedText type="small" themeColor="textSecondary">
            {detail}
          </ThemedText>
        )}
      </View>
      {selected && (
        <ThemedText type="smallBold" themeColor="text">
          ✓
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
  value: {
    flexShrink: 1,
    maxWidth: '60%',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  sheet: {
    flex: 1,
  },
  sheetInner: {
    flex: 1,
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.three,
  },
  sheetTitle: {
    fontSize: 18,
  },
  search: {
    fontFamily: Fonts.light,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 16,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.three,
  },
  optionText: {
    flex: 1,
    gap: Spacing.half,
  },
  empty: {
    textAlign: 'center',
    padding: Spacing.four,
  },
});
