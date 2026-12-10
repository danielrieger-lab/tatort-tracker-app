import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';

type Props<K extends string> = {
  tabs: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
};

/** Reiter im Stil der PWA (Version 2): Text, aktiver Reiter weiß und unterstrichen. */
export function SegmentedTabs<K extends string>({ tabs, value, onChange }: Props<K>) {
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const active = tab.key === value;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(tab.key)}
            style={styles.tab}>
            <ThemedText style={[styles.label, { color: active ? '#ffffff' : '#b8c5b5' }]}>{tab.label}</ThemedText>
            <View style={[styles.underline, active && styles.underlineActive]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(244, 241, 232, 0.18)',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingTop: Spacing.two,
  },
  label: {
    fontFamily: Fonts.black,
    fontSize: 15,
    lineHeight: 20,
    paddingBottom: Spacing.two,
  },
  underline: {
    alignSelf: 'stretch',
    height: 3,
    marginBottom: -1,
    borderRadius: 2,
  },
  underlineActive: {
    backgroundColor: '#ffffff',
  },
});
