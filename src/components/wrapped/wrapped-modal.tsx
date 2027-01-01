import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ExportSheet } from '@/components/wrapped/export-sheet';
import { Paper, paperColor, PostIt } from '@/components/wrapped/post-it';
import { INNER_RING, IntroText, LOGO, LOGO_CENTER, LOGO_RING, StickOn, tilt, Wall, WALL } from '@/components/wrapped/wall';
import { Spacing } from '@/constants/theme';
import type { Wrapped } from '@/lib/wrapped';

type Props = {
  wrapped: Wrapped;
  displayName: string;
  onClose: () => void;
};

const AIM_MS = 450;
const HEADER = 64;
const FOOTER = 56;
const SHIFTS = [
  [-0.03, -0.05],
  [0.03, 0.02],
  [-0.02, 0.05],
  [0.03, -0.03],
];

/** Jahresrückblick im Vollbild: tippen blättert durch die Post-its, am Ende hängen alle an der Wand. */
export function WrappedModal({ wrapped, displayName, onClose }: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState(0);
  const [exporting, setExporting] = useState(false);

  const { notes } = wrapped;
  const steps = notes.length + 2; // Auftakt, Zettel, Wand
  const isIntro = step === 0;
  const isWall = step === steps - 1;
  const note = notes[step - 1];

  const top = insets.top + HEADER;
  const areaHeight = height - top - insets.bottom - FOOTER;
  const noteSize = Math.min(width - 56, areaHeight * 0.72, 380);
  const logoSize = Math.min(width, areaHeight * 0.66, 420);

  const [shiftX, shiftY] = SHIFTS[step % SHIFTS.length];
  const logoCenterY = top + logoSize * LOGO_CENTER.y;
  const target = isIntro
    ? { x: width / 2, y: logoCenterY, ring: logoSize * LOGO_RING }
    : isWall
      ? { x: width / 2, y: top + areaHeight / 2, ring: Math.max(width, height) * 1.3 }
      : {
          x: width / 2 + shiftX * width,
          y: top + areaHeight / 2 + shiftY * areaHeight,
          ring: noteSize * 1.18,
        };

  const go = (next: number) => setStep(Math.max(0, Math.min(steps - 1, next)));

  return (
    <Modal
      visible
      animationType="fade"
      onRequestClose={exporting ? () => setExporting(false) : onClose}
      statusBarTranslucent
      navigationBarTranslucent>
      <View style={styles.root} accessibilityViewIsModal>
        <Crosshair x={target.x} y={target.y} ring={target.ring} startRing={Math.max(width, height) * 2} still={reduceMotion} />

        {/* Blättern wie in Storys: links zurück, rechts weiter */}
        {!isWall && (
          <View style={styles.touchAreas}>
            <Pressable
              style={styles.touchBack}
              disabled={isIntro}
              accessibilityRole="button"
              accessibilityLabel="Zurück"
              onPress={() => go(step - 1)}
            />
            <Pressable
              style={styles.touchNext}
              accessibilityRole="button"
              accessibilityLabel="Weiter"
              onPress={() => go(step + 1)}
            />
          </View>
        )}

        {isIntro && (
          <Intro
            wrapped={wrapped}
            displayName={displayName}
            logo={{
              left: width / 2 - logoSize * LOGO_CENTER.x,
              top: logoCenterY - logoSize * LOGO_CENTER.y,
              size: logoSize,
            }}
            noteTop={top + logoSize * 0.86}
            noteSize={Math.min(260, areaHeight - logoSize * 0.9)}
            still={reduceMotion}
          />
        )}

        {note && (
          <View pointerEvents="none" style={{ position: 'absolute', left: target.x - noteSize / 2, top: target.y - noteSize / 2 }}>
            <StickOn key={note.key} angle={tilt(step)} delay={AIM_MS * 0.7} still={reduceMotion}>
              <PostIt note={note} size={noteSize} color={paperColor(step - 1)} />
            </StickOn>
          </View>
        )}

        {isWall && (
          <Wall wrapped={wrapped} width={width} top={top} height={areaHeight} still={reduceMotion} onOpen={(index) => go(index + 1)} />
        )}

        <View style={[styles.header, { top: insets.top + Spacing.two }]}>
          <View style={styles.progress}>
            {Array.from({ length: steps }, (_, index) => (
              <View key={index} style={[styles.segment, index <= step && styles.segmentDone]} />
            ))}
          </View>
          <View style={styles.headerRow}>
            <ThemedText type="smallBold">{isWall ? `Deine Ermittlerwand · ${wrapped.title}` : ''}</ThemedText>
            <Pressable accessibilityRole="button" accessibilityLabel="Schließen" hitSlop={12} onPress={onClose}>
              <ThemedText style={styles.close}>×</ThemedText>
            </Pressable>
          </View>
        </View>

        <View style={[styles.footer, { bottom: insets.bottom + Spacing.two }]} pointerEvents={isWall ? 'auto' : 'none'}>
          {isWall ? (
            <View style={styles.footerButtons}>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => go(0)} style={styles.again}>
                <ThemedText type="smallBold">Noch mal</ThemedText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Karten teilen oder in den Fotos sichern"
                hitSlop={8}
                onPress={() => setExporting(true)}
                style={styles.again}>
                <ThemedText type="smallBold">Exportieren</ThemedText>
              </Pressable>
            </View>
          ) : (
            isIntro && (
              <ThemedText type="small" themeColor="textSecondary">
                Tippen zum Ermitteln
              </ThemedText>
            )
          )}
        </View>

        {exporting && <ExportSheet wrapped={wrapped} displayName={displayName} onClose={() => setExporting(false)} />}
      </View>
    </Modal>
  );
}

type CrosshairProps = { x: number; y: number; ring: number; startRing: number; still: boolean };

/** Tatort-Fadenkreuz, das auf das jeweils nächste Ziel schwenkt. */
function Crosshair({ x, y, ring, startRing, still }: CrosshairProps) {
  const cx = useSharedValue(x);
  const cy = useSharedValue(y);
  const size = useSharedValue(still ? ring : startRing);

  useEffect(() => {
    const config = { duration: still ? 0 : AIM_MS, easing: Easing.inOut(Easing.cubic) };
    cx.set(withTiming(x, config));
    cy.set(withTiming(y, config));
    size.set(withTiming(ring, { ...config, duration: still ? 0 : ring < size.get() * 0.6 ? 900 : AIM_MS }));
  }, [x, y, ring, still, cx, cy, size]);

  const horizontal = useAnimatedStyle(() => ({ transform: [{ translateY: cy.get() - 0.75 }] }));
  const vertical = useAnimatedStyle(() => ({ transform: [{ translateX: cx.get() - 0.75 }] }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View style={[styles.lineHorizontal, horizontal]} />
      <Animated.View style={[styles.lineVertical, vertical]} />
      <Ring cx={cx} cy={cy} size={size} ratio={1} />
      <Ring cx={cx} cy={cy} size={size} ratio={INNER_RING} />
    </View>
  );
}

type RingProps = { cx: SharedValue<number>; cy: SharedValue<number>; size: SharedValue<number>; ratio: number };

function Ring({ cx, cy, size, ratio }: RingProps) {
  // Breite statt Skalierung, damit die Linie immer gleich dünn bleibt
  const style = useAnimatedStyle(() => {
    const d = size.get() * ratio;
    return { width: d, height: d, borderRadius: d / 2, left: cx.get() - d / 2, top: cy.get() - d / 2 };
  });
  return <Animated.View style={[styles.ring, style]} />;
}

type IntroProps = {
  wrapped: Wrapped;
  displayName: string;
  logo: { left: number; top: number; size: number };
  noteTop: number;
  noteSize: number;
  still: boolean;
};

function Intro({ wrapped, displayName, logo, noteTop, noteSize, still }: IntroProps) {
  const opacity = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) opacity.set(withDelay(700, withTiming(1, { duration: 400 })));
  }, [still, opacity]);
  const logoStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View style={[{ position: 'absolute', left: logo.left, top: logo.top }, logoStyle]}>
        <Image source={LOGO} style={{ width: logo.size, height: logo.size }} accessibilityLabel="Tatort Tracker" />
      </Animated.View>
      <View style={[styles.introNote, { top: noteTop }]}>
        <StickOn angle={-4} delay={1100} still={still}>
          <Paper size={noteSize} height={noteSize * 0.72} color={paperColor(0)}>
            <IntroText wrapped={wrapped} displayName={displayName} size={noteSize} />
          </Paper>
        </StickOn>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: WALL,
  },
  lineHorizontal: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1.5,
    backgroundColor: '#ffffff',
    opacity: 0.85,
  },
  lineVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 1.5,
    backgroundColor: '#ffffff',
    opacity: 0.85,
  },
  ring: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.85)',
  },
  touchAreas: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
  },
  touchBack: {
    flex: 3,
  },
  touchNext: {
    flex: 7,
  },
  header: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    gap: Spacing.two,
    pointerEvents: 'box-none',
  },
  progress: {
    flexDirection: 'row',
    gap: 4,
    pointerEvents: 'none',
  },
  segment: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  segmentDone: {
    backgroundColor: '#ffffff',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    pointerEvents: 'box-none',
  },
  close: {
    fontSize: 34,
    lineHeight: 38,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  footerButtons: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  again: {
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    borderRadius: 4,
    backgroundColor: WALL,
  },
  introNote: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
