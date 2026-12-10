import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  value: number;
  minimum: number;
  onChange: (value: number) => void;
};

export function WatchCountStepper({ value, minimum, onChange }: Props) {
  const theme = useTheme();
  const button = (label: string, delta: number, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={delta > 0 ? 'Einmal mehr gesehen' : 'Einmal weniger gesehen'}
      disabled={disabled}
      hitSlop={6}
      onPress={() => onChange(value + delta)}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: theme.backgroundElement, borderColor: theme.cardBorder, opacity: disabled ? 0.35 : pressed ? 0.7 : 1 },
      ]}>
      <ThemedText type="smallBold">{label}</ThemedText>
    </Pressable>
  );

  return (
    <View style={styles.container} accessibilityLabel={`${value}-mal gesehen`}>
      {button('−', -1, value <= minimum)}
      <ThemedText type="smallBold" style={styles.value}>
        {value}×
      </ThemedText>
      {button('+', 1, value >= 99)}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  button: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    minWidth: 28,
    textAlign: 'center',
  },
});
