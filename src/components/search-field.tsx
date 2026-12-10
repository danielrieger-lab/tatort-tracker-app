import { Image } from 'expo-image';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
};

/** Suchfeld im Stil der PWA (Version 2) mit Löschen-Button. */
export function SearchField({ value, onChangeText, placeholder }: Props) {
  const theme = useTheme();
  return (
    <View style={[styles.field, { backgroundColor: theme.backgroundElement, borderColor: theme.inputBorder }]}>
      <Image source={require('@/assets/images/nav/search.svg')} style={styles.icon} tintColor={theme.textSecondary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="rgba(255, 255, 255, 0.75)"
        accessibilityLabel="Folgen suchen"
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="never"
        style={[styles.input, { color: theme.text }]}
      />
      {value.length > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel="Suche leeren" hitSlop={10} onPress={() => onChangeText('')}>
          <ThemedText style={styles.clear}>×</ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  icon: {
    width: 20,
    height: 20,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
    fontFamily: Fonts.light,
    fontSize: 16,
  },
  clear: {
    fontSize: 24,
    lineHeight: 26,
  },
});
