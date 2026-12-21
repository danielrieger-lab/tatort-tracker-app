import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props<K extends string> = {
  options: readonly { key: K; label: string }[];
  value: K | null;
  onChange: (key: K | null) => void;
};

/** Filter als Chips; höchstens einer ist aktiv, erneutes Antippen hebt ihn auf. */
export function FilterChips<K extends string>({ options, value, onChange }: Props<K>) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      {options.map(({ key, label }) => {
        const active = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => onChange(active ? null : key)}
            style={[
              styles.chip,
              {
                backgroundColor: active ? theme.text : theme.backgroundElement,
                borderColor: active ? theme.text : theme.cardBorder,
              },
            ]}>
            <ThemedText style={[styles.label, { color: active ? theme.background : theme.text }]}>{label}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    paddingTop: Spacing.two,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  label: {
    fontFamily: Fonts.black,
    fontSize: 13,
    lineHeight: 18,
  },
});
