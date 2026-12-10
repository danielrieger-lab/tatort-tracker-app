import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CategoryKey } from '@/hooks/use-episode-rating';

const ICONS: Record<CategoryKey, number> = {
  caseQuality: require('@/assets/images/rating/case-quality.svg'),
  teamRating: require('@/assets/images/rating/team.svg'),
  direction: require('@/assets/images/rating/direction.svg'),
  suspense: require('@/assets/images/rating/suspense.svg'),
  scariness: require('@/assets/images/rating/scariness.svg'),
};

const ICON_SIZE = 28;

type Props = {
  category: CategoryKey;
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
};

/** Fünf antippbare Symbole; erneutes Antippen des gewählten Werts setzt die Bewertung zurück (wie in der PWA). */
export function RatingIcons({ category, label, value, onChange }: Props) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <ThemedText style={styles.label}>{label}</ThemedText>
      <View style={styles.icons} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {[1, 2, 3, 4, 5].map((step) => {
          const filled = value != null && step <= value;
          return (
            <Pressable
              key={step}
              accessibilityRole="radio"
              accessibilityState={{ checked: value === step }}
              accessibilityLabel={`${label}: ${step} von 5`}
              hitSlop={4}
              onPress={() => onChange(value === step ? null : step)}
              style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
              <Image
                source={ICONS[category]}
                style={[styles.icon, { opacity: filled ? 1 : 0.32 }, filled && styles.iconFilled]}
                tintColor={theme.text}
                contentFit="contain"
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Nur-Anzeige für die Gesamtbewertung. */
export function OverallRating({ value }: { value: number | null }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <ThemedText style={[styles.label, styles.overallLabel]}>Gesamtbewertung</ThemedText>
      <View style={styles.overall}>
        <ThemedText type="smallBold">{value == null ? '–' : value.toFixed(1).replace('.', ',')}/5</ThemedText>
        <View style={styles.icons} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {[1, 2, 3, 4, 5].map((step) => (
            <ThemedText
              key={step}
              style={[styles.star, { color: theme.text, opacity: value != null && step <= Math.round(value) ? 1 : 0.32 }]}>
              ★
            </ThemedText>
          ))}
        </View>
      </View>
    </View>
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
  overallLabel: {
    fontFamily: Fonts.black,
  },
  icons: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
  button: {
    width: 36,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    transform: [{ scale: 0.9 }],
  },
  icon: {
    width: ICON_SIZE,
    height: ICON_SIZE,
  },
  iconFilled: {
    transform: [{ scale: 1.1 }],
  },
  overall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  star: {
    fontSize: 20,
    lineHeight: 24,
  },
});
