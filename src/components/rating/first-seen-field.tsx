import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, todayIso } from '@/lib/catalog';

type Props = {
  value: string | null; // "YYYY-MM-DD"
  onChange: (value: string | null) => void;
  /** für Bedienungshilfen, z. B. "Zuletzt gesehen" */
  label?: string;
};

function toDate(iso: string) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function toIso(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function FirstSeenField({ value, onChange, label = 'Zuerst gesehen' }: Props) {
  const theme = useTheme();
  const current = toDate(value ?? todayIso());
  const maximumDate = new Date();

  const clearButton = value ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Datum entfernen" hitSlop={8} onPress={() => onChange(null)}>
      <ThemedText type="small" themeColor="textSecondary">
        Leeren
      </ThemedText>
    </Pressable>
  ) : null;

  if (Platform.OS === 'ios') {
    return (
      <View style={styles.row}>
        {value ? (
          <DateTimePicker
            value={current}
            mode="date"
            display="compact"
            locale="de-DE"
            maximumDate={maximumDate}
            themeVariant="dark"
            accentColor={theme.text}
            onValueChange={(_, date) => onChange(toIso(date))}
          />
        ) : (
          <SetButton onPress={() => onChange(todayIso())} />
        )}
        {clearButton}
      </View>
    );
  }

  const openAndroid = () =>
    DateTimePickerAndroid.open({
      value: current,
      mode: 'date',
      maximumDate,
      onValueChange: (_, date) => onChange(toIso(date)),
    });

  return (
    <View style={styles.row}>
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} am ${formatDate(value)}, ändern`}
          onPress={openAndroid}
          style={[styles.pill, { backgroundColor: theme.backgroundElement, borderColor: theme.cardBorder }]}>
          <ThemedText type="smallBold">{formatDate(value)}</ThemedText>
        </Pressable>
      ) : (
        <SetButton onPress={openAndroid} />
      )}
      {clearButton}
    </View>
  );
}

function SetButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.pill, { backgroundColor: theme.backgroundElement, borderColor: theme.cardBorder }]}>
      <ThemedText type="small" themeColor="textSecondary">
        Datum wählen
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
