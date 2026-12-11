import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  visible: boolean;
  displayName: string;
  email: string | null;
  onSaveName: (name: string) => Promise<string>;
  onSignOut: () => void;
  onClose: () => void;
};

/** Dialog "Profil": Anzeigename ändern und abmelden. */
export function ProfileSheet({ visible, displayName, email, onSaveName, onSignOut, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible && (
        <SheetContent displayName={displayName} email={email} onSaveName={onSaveName} onSignOut={onSignOut} onClose={onClose} />
      )}
    </Modal>
  );
}

function SheetContent({ displayName, email, onSaveName, onSignOut, onClose }: Omit<Props, 'visible'>) {
  const theme = useTheme();
  const [name, setName] = useState(displayName);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const trimmed = name.trim();
  const unchanged = trimmed === displayName;
  const canSave = !saving && !unchanged && trimmed.length >= 1 && trimmed.length <= 40;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setMessage(null);
    try {
      const saved = await onSaveName(trimmed);
      setName(saved);
      setMessage({ text: 'Anzeigename gespeichert.' });
    } catch (err) {
      setMessage({ text: (err as Error).message, error: true });
    } finally {
      setSaving(false);
    }
  };

  const confirmSignOut = () => {
    Alert.alert('Abmelden?', 'Deine Bewertungen bleiben gespeichert. Du kannst dich jederzeit wieder anmelden.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Abmelden',
        style: 'destructive',
        onPress: () => {
          onClose();
          onSignOut();
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
      <Pressable accessibilityLabel="Schließen" style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={[styles.card, { backgroundColor: theme.sheet, borderColor: theme.cardBorder }]}>
        <ThemedText style={styles.title}>Profil</ThemedText>
        {email && (
          <ThemedText type="small" themeColor="textSecondary">
            Angemeldet als {email}
          </ThemedText>
        )}

        <View style={styles.field}>
          <ThemedText style={styles.label}>ANZEIGENAME</ThemedText>
          <TextInput
            value={name}
            onChangeText={(value) => {
              setName(value);
              setMessage(null);
            }}
            maxLength={40}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={save}
            accessibilityLabel="Anzeigename"
            placeholder="Dein Name"
            placeholderTextColor={theme.textSecondary}
            style={[styles.input, { backgroundColor: theme.input, borderColor: theme.inputBorder, color: theme.text }]}
          />
          <ThemedText type="small" themeColor="textSecondary">
            Sehen deine Freunde auf der Social-Seite und bei deinen Kommentaren.
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            disabled={!canSave}
            onPress={save}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: theme.nav, opacity: !canSave ? 0.5 : pressed ? 0.8 : 1 },
            ]}>
            {saving ? (
              <ActivityIndicator color={theme.onNav} />
            ) : (
              <ThemedText type="smallBold" style={{ color: theme.onNav }}>
                Speichern
              </ThemedText>
            )}
          </Pressable>
          {message && (
            <ThemedText type="small" themeColor={message.error ? 'danger' : 'text'}>
              {message.text}
            </ThemedText>
          )}
        </View>

        <View style={[styles.divider, { backgroundColor: theme.cardBorder }]} />

        <Pressable
          accessibilityRole="button"
          onPress={confirmSignOut}
          style={({ pressed }) => [styles.button, styles.outline, pressed && styles.pressed]}>
          <ThemedText type="smallBold">Abmelden</ThemedText>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            Schließen
          </ThemedText>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(10, 4, 20, 0.6)',
  },
  card: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    gap: Spacing.two,
  },
  title: {
    fontFamily: Fonts.black,
    fontSize: 28,
    lineHeight: 32,
  },
  field: {
    marginTop: Spacing.two,
    gap: Spacing.two,
  },
  label: {
    fontFamily: Fonts.black,
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 0.5,
  },
  input: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: Fonts.light,
    fontSize: 17,
  },
  button: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outline: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: Spacing.two,
  },
  close: {
    alignSelf: 'center',
    padding: Spacing.two,
  },
  pressed: {
    opacity: 0.75,
  },
});
