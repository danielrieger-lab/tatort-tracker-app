import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { IRIS_RATIO } from '@/constants/avatar';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CropRect, SourceImage } from '@/lib/avatar';

type Props = {
  image: SourceImage | null;
  onCancel: () => void;
  onConfirm: (crop: CropRect) => void;
};

/** Breite des dunklen Rands um das Sichtfenster (muss den ganzen Bildschirm abdecken) */
const MASK_BORDER = 1200;
/** Kleinster Ausschnitt in Bildpunkten – weiter hineinzoomen bringt nur Unschärfe */
const MIN_CROP_PX = 72;

/**
 * Maske zum Ausrichten der Iris: Das Foto wird verschoben und gezoomt, bis die Iris
 * im kleinen Kreis liegt. Gespeichert wird der große Kreis – im Profil umschließt der
 * kleinste Radar-Kreis dann genau die Iris.
 */
export function IrisCropper({ image, onCancel, onConfirm }: Props) {
  return (
    <Modal visible={image != null} animationType="slide" presentationStyle="fullScreen" onRequestClose={onCancel}>
      {image && <CropperContent key={image.uri} image={image} onCancel={onCancel} onConfirm={onConfirm} />}
    </Modal>
  );
}

function CropperContent({ image, onCancel, onConfirm }: Props & { image: SourceImage }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();

  const circle = Math.min(screenWidth - 48, 340);
  const stageHeight = circle + 120;
  const iris = circle * IRIS_RATIO;
  // Grundgröße: Das Bild füllt den Kreis gerade aus
  const base = Math.max(circle / image.width, circle / image.height);
  const displayWidth = image.width * base;
  const displayHeight = image.height * base;
  const maxScale = Math.max(1, circle / (MIN_CROP_PX * base));

  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const startScale = useSharedValue(1);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const clampOffset = (value: number, size: number, s: number) => {
    'worklet';
    const limit = Math.max(0, (size * s - circle) / 2);
    return Math.min(limit, Math.max(-limit, value));
  };

  const pan = usePanGesture({
    onActivate: () => {
      'worklet';
      startX.set(x.get());
      startY.set(y.get());
    },
    onUpdate: (event) => {
      'worklet';
      x.set(clampOffset(startX.get() + event.translationX, displayWidth, scale.get()));
      y.set(clampOffset(startY.get() + event.translationY, displayHeight, scale.get()));
    },
  });

  const pinch = usePinchGesture({
    onActivate: () => {
      'worklet';
      startScale.set(scale.get());
      startX.set(x.get());
      startY.set(y.get());
    },
    onUpdate: (event) => {
      'worklet';
      const next = Math.min(maxScale, Math.max(1, startScale.get() * event.scale));
      const factor = next / startScale.get();
      scale.set(next);
      // um die Mitte des Kreises zoomen: Versatz wächst mit
      x.set(clampOffset(startX.get() * factor, displayWidth, next));
      y.set(clampOffset(startY.get() * factor, displayHeight, next));
    },
  });

  const gesture = useSimultaneousGestures(pan, pinch);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
  }));

  const zoomBy = (factor: number) => {
    const next = Math.min(maxScale, Math.max(1, scale.get() * factor));
    const applied = next / scale.get();
    scale.set(withTiming(next));
    x.set(withTiming(clampOffset(x.get() * applied, displayWidth, next)));
    y.set(withTiming(clampOffset(y.get() * applied, displayHeight, next)));
  };

  const confirm = () => {
    // Bildschirm → Bildpunkte: Kreismitte im Originalbild und Kreisdurchmesser
    const pixelsPerPoint = 1 / (base * scale.get());
    const size = Math.min(image.width, image.height, circle * pixelsPerPoint);
    const centerX = image.width / 2 - x.get() * pixelsPerPoint;
    const centerY = image.height / 2 - y.get() * pixelsPerPoint;
    const originX = Math.min(image.width - size, Math.max(0, centerX - size / 2));
    const originY = Math.min(image.height - size, Math.max(0, centerY - size / 2));
    onConfirm({
      originX: Math.round(originX),
      originY: Math.round(originY),
      width: Math.floor(size),
      height: Math.floor(size),
    });
  };

  return (
    <GestureHandlerRootView style={[styles.screen, { backgroundColor: theme.background, paddingTop: insets.top + Spacing.three }]}>
      <View style={styles.header}>
        <ThemedText style={styles.eyebrow}>Profilbild</ThemedText>
        <ThemedText style={styles.title}>Iris ausrichten</ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.hint}>
          Verschiebe das Foto mit einem Finger und zoome mit zwei, bis deine Iris genau im kleinen Kreis liegt.
        </ThemedText>
      </View>

      <GestureDetector gesture={gesture}>
        <View style={[styles.stage, { height: stageHeight }]} accessibilityLabel="Fotoausschnitt, verschieben und zoomen">
          <Animated.Image
            source={{ uri: image.uri }}
            style={[
              {
                position: 'absolute',
                width: displayWidth,
                height: displayHeight,
                left: screenWidth / 2 - displayWidth / 2,
                top: stageHeight / 2 - displayHeight / 2,
              },
              imageStyle,
            ]}
          />
          {/* Abdunkeln außerhalb des Kreises: sehr breiter Rand um ein rundes Loch */}
          <View
            pointerEvents="none"
            style={[
              styles.mask,
              {
                width: circle + MASK_BORDER * 2,
                height: circle + MASK_BORDER * 2,
                borderRadius: circle / 2 + MASK_BORDER,
                left: screenWidth / 2 - circle / 2 - MASK_BORDER,
                top: stageHeight / 2 - circle / 2 - MASK_BORDER,
              },
            ]}
          />
          {/* Tatort-Fadenkreuz: Linien und Kreise */}
          <View pointerEvents="none" style={[styles.lineHorizontal, { top: stageHeight / 2 - 1 }]} />
          <View pointerEvents="none" style={[styles.lineVertical, { left: screenWidth / 2 - 1 }]} />
          <View
            pointerEvents="none"
            style={[
              styles.ring,
              { width: circle, height: circle, borderRadius: circle / 2, left: screenWidth / 2 - circle / 2, top: stageHeight / 2 - circle / 2 },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.ring,
              styles.irisRing,
              { width: iris, height: iris, borderRadius: iris / 2, left: screenWidth / 2 - iris / 2, top: stageHeight / 2 - iris / 2 },
            ]}
          />
        </View>
      </GestureDetector>

      <View style={styles.zoomRow}>
        <ZoomButton label="−" accessibilityLabel="Verkleinern" onPress={() => zoomBy(1 / 1.4)} />
        <ThemedText type="small" themeColor="textSecondary">
          Zoom
        </ThemedText>
        <ZoomButton label="+" accessibilityLabel="Vergrößern" onPress={() => zoomBy(1.4)} />
      </View>

      <View style={[styles.actions, { paddingBottom: insets.bottom + Spacing.three }]}>
        <Pressable accessibilityRole="button" onPress={onCancel} style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.pressed]}>
          <ThemedText type="smallBold">Abbrechen</ThemedText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={confirm}
          style={({ pressed }) => [styles.button, { backgroundColor: theme.nav }, pressed && styles.pressed]}>
          <ThemedText type="smallBold" style={{ color: theme.onNav }}>
            Übernehmen
          </ThemedText>
        </Pressable>
      </View>
    </GestureHandlerRootView>
  );
}

function ZoomButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.zoomButton, pressed && styles.pressed]}>
      <ThemedText style={styles.zoomLabel}>{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    gap: Spacing.one,
    marginBottom: Spacing.three,
  },
  eyebrow: {
    fontFamily: Fonts.black,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: Fonts.black,
    fontSize: 32,
    lineHeight: 36,
  },
  hint: {
    fontSize: 15,
    lineHeight: 21,
  },
  stage: {
    width: '100%',
    overflow: 'hidden',
  },
  mask: {
    position: 'absolute',
    borderWidth: MASK_BORDER,
    borderColor: 'rgba(30, 12, 52, 0.82)',
  },
  ring: {
    position: 'absolute',
    borderWidth: 3,
    borderColor: '#ffffff',
  },
  irisRing: {
    borderWidth: 2,
  },
  lineHorizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  lineVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  zoomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.four,
    marginTop: Spacing.three,
  },
  zoomButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomLabel: {
    fontFamily: Fonts.black,
    fontSize: 24,
    lineHeight: 28,
  },
  actions: {
    marginTop: 'auto',
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
  },
  button: {
    flex: 1,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondary: {
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  pressed: {
    opacity: 0.75,
  },
});
