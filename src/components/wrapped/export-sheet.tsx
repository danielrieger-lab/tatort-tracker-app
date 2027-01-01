import { type ComponentRef, useRef, useState } from 'react';
import { ActivityIndicator, PixelRatio, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { ThemedText } from '@/components/themed-text';
import { CARD_RATIO, cardCount, cardTitle, ExportCard } from '@/components/wrapped/export-card';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { canSaveImages, saveImage, shareImage } from '@/lib/save-images';
import { useTeamImage } from '@/lib/team-images';
import type { Wrapped } from '@/lib/wrapped';

type Props = {
  wrapped: Wrapped;
  displayName: string;
  onClose: () => void;
};

const COLUMNS = 3;
const GAP = 12;
/** Die Bilder werden auf jedem Gerät 1080 Pixel breit (Story-Format 1080 × 1920). */
const CAPTURE_WIDTH = 1080 / PixelRatio.get();

/** Auswahl am Ende des Rückblicks: einzelne Karte teilen oder alle in den Fotos sichern. */
export function ExportSheet({ wrapped, displayName, onClose }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cards = useRef<(ComponentRef<typeof View> | null)[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  // Karten mit Bild erst fotografieren, wenn es geladen ist
  const teamIndex = wrapped.notes.findIndex((note) => note.team) + 1;
  const hasTeamImage = useTeamImage(wrapped.notes[teamIndex - 1]?.team) !== null;
  const [loaded, setLoaded] = useState<number[]>([]);
  const ready = loaded.includes(0) && (!hasTeamImage || loaded.includes(teamIndex));

  const count = cardCount(wrapped);
  const last = count - 1;
  const indexes = Array.from({ length: count }, (_, index) => index);
  const thumbWidth = Math.floor((Math.min(width, 560) - 2 * Spacing.three - (COLUMNS - 1) * GAP) / COLUMNS);

  const capture = (index: number) => captureRef(cards.current[index], { format: 'png', result: 'tmpfile' });

  const run = async (action: () => Promise<string | null>) => {
    if (busy || !ready) return;
    setBusy(true);
    setStatus(null);
    try {
      setStatus(await action());
    } catch (error) {
      setStatus(`Export fehlgeschlagen: ${(error as Error).message}`);
    }
    setBusy(false);
  };

  const share = (index: number) =>
    run(async () => {
      await shareImage(await capture(index), cardTitle(wrapped, index));
      return null;
    });

  const saveAll = () =>
    run(async () => {
      if (!(await canSaveImages())) {
        return 'Ohne Zugriff auf deine Fotos geht das nicht. Du kannst ihn in den Einstellungen des Handys erlauben.';
      }
      for (const index of indexes) {
        setStatus(`Karte ${index + 1} von ${count} …`);
        await saveImage(await capture(index));
      }
      return `${count} Karten in deinen Fotos gesichert.`;
    });

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Karten in voller Größe. Sie liegen verdeckt unter der Auswahl, weil das System nur
          fotografieren kann, was wirklich im Fenster liegt. */}
      <View
        style={styles.stage}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        {indexes.map((index) => (
          <View
            key={index}
            ref={(view) => {
              cards.current[index] = view;
            }}
            collapsable={false}
            style={styles.stageCard}>
            <ExportCard
              wrapped={wrapped}
              displayName={displayName}
              index={index}
              width={CAPTURE_WIDTH}
              onImageReady={() => setLoaded((current) => (current.includes(index) ? current : [...current, index]))}
            />
          </View>
        ))}
      </View>

      <View style={[styles.sheet, { backgroundColor: theme.background, paddingTop: insets.top + Spacing.three }]}>
        <View style={styles.header}>
          <ThemedText type="subtitle">Exportieren</ThemedText>
          <Pressable accessibilityRole="button" accessibilityLabel="Zurück zur Ermittlerwand" hitSlop={12} onPress={onClose}>
            <ThemedText style={styles.close}>×</ThemedText>
          </Pressable>
        </View>
        <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
          Tippe eine Karte an, um sie einzeln zu teilen oder zu sichern.
        </ThemedText>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.grid}>
          {indexes.map((index) => (
            <Pressable
              key={index}
              accessibilityRole="button"
              accessibilityLabel={`${cardTitle(wrapped, index)} teilen`}
              disabled={busy || !ready}
              onPress={() => share(index)}
              style={({ pressed }) => [{ width: thumbWidth }, pressed && styles.pressed]}>
              <View
                style={[styles.thumb, { height: thumbWidth * CARD_RATIO, borderColor: theme.border }]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants">
                <ExportCard wrapped={wrapped} displayName={displayName} index={index} width={thumbWidth} />
              </View>
              <ThemedText style={styles.thumbLabel} numberOfLines={2}>
                {cardTitle(wrapped, index)}
              </ThemedText>
            </Pressable>
          ))}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three, borderTopColor: theme.border }]}>
          {status && (
            <ThemedText type="small" style={styles.status} accessibilityLiveRegion="polite">
              {status}
            </ThemedText>
          )}
          <View style={styles.buttons}>
            <ExportButton label="Endkarte teilen" disabled={busy || !ready} onPress={() => share(last)} />
            <ExportButton label="Alle sichern" primary disabled={busy || !ready} busy={busy || !ready} onPress={saveAll} />
          </View>
        </View>
      </View>
    </View>
  );
}

type ButtonProps = { label: string; primary?: boolean; disabled: boolean; busy?: boolean; onPress: () => void };

function ExportButton({ label, primary, disabled, busy, onPress }: ButtonProps) {
  const theme = useTheme();
  const color = primary ? theme.navIcon : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { borderColor: primary ? theme.nav : theme.border, backgroundColor: primary ? theme.nav : 'transparent' },
        pressed && styles.pressed,
      ]}>
      {busy ? <ActivityIndicator color={color} /> : <ThemedText type="smallBold" style={{ color }}>{label}</ThemedText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stage: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  stageCard: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  sheet: {
    ...StyleSheet.absoluteFill,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
  },
  close: {
    fontSize: 34,
    lineHeight: 38,
  },
  hint: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
  },
  scroll: {
    flex: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  thumb: {
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  thumbLabel: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 15,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  footer: {
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderTopWidth: 1,
  },
  status: {
    textAlign: 'center',
  },
  buttons: {
    flexDirection: 'row',
    gap: GAP,
  },
  button: {
    flex: 1,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 23,
  },
});
