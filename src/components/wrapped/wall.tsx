import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { MiniPostIt, paperColor } from '@/components/wrapped/post-it';
import { Fonts } from '@/constants/theme';
import type { Wrapped } from '@/lib/wrapped';

// Bausteine der Ermittlerwand, gemeinsam genutzt von Rückblick und Export

// Das App-Icon enthält Logo und Fadenkreuz; die Wand hat genau seine Hintergrundfarbe,
// damit die Linien des Icons nahtlos in die der Wand übergehen.
export const LOGO = require('@/assets/images/icon.png');
export const WALL = '#341759';
export const LOGO_CENTER = { x: 522 / 1024, y: 520 / 1024 };
export const LOGO_RING = 955 / 1024;
export const INNER_RING = 572 / 955;

const THREAD = '#d5202f';
const COLUMNS = 3;

// feste "Zufallswerte", damit die Zettel bei jedem Öffnen gleich hängen
const TILTS = [-3, 2.5, -1.5, 3.5, -2.5, 1.5];
export const tilt = (index: number) => TILTS[index % TILTS.length];

type StickOnProps = { angle: number; delay: number; still: boolean; children: React.ReactNode };

/** Lässt einen Zettel auf die Wand "klatschen". */
export function StickOn({ angle, delay, still, children }: StickOnProps) {
  const progress = useSharedValue(still ? 1 : 0);

  useEffect(() => {
    if (!still) progress.set(withDelay(delay, withSpring(1, { damping: 15, stiffness: 170 })));
  }, [delay, still, progress]);

  const style = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: Math.min(1, p * 3),
      transform: [{ scale: 1.5 - 0.5 * p }, { rotate: `${angle + (1 - p) * 10}deg` }],
    };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}

type IntroTextProps = { wrapped: Wrapped; displayName: string; size: number };

/** Beschriftung des ersten Zettels: "Die Akte 2026" und Name. */
export function IntroText({ wrapped, displayName, size }: IntroTextProps) {
  return (
    <View style={styles.introText}>
      <Text allowFontScaling={false} numberOfLines={2} style={[styles.introTitle, { fontSize: size * 0.15, lineHeight: size * 0.16 }]}>
        {wrapped.isYear ? `Die Akte ${wrapped.year}` : 'Deine gesamte Akte'}
      </Text>
      <Text allowFontScaling={false} numberOfLines={2} style={[styles.introName, { fontSize: size * 0.075, lineHeight: size * 0.095 }]}>
        {displayName}
      </Text>
    </View>
  );
}

type WallProps = {
  wrapped: Wrapped;
  width: number;
  top: number;
  height: number;
  still: boolean;
  /** ohne Angabe sind die Zettel nicht antippbar (Export) */
  onOpen?: (index: number) => void;
};

/** Alle Zettel auf einmal, mit rotem Faden von Reißzwecke zu Reißzwecke. */
export function Wall({ wrapped, width, top, height, still, onOpen }: WallProps) {
  const { notes } = wrapped;
  const rows = Math.ceil(notes.length / COLUMNS);
  const wallWidth = Math.min(width, 560);
  const cellWidth = wallWidth / COLUMNS;
  const cellHeight = height / rows;
  const size = Math.min(cellWidth, cellHeight) * 0.86;

  const spots = notes.map((_, index) => {
    const row = Math.floor(index / COLUMNS);
    const inRow = Math.min(COLUMNS, notes.length - row * COLUMNS);
    // Schlangenlinie, damit der Faden nicht quer über die Wand springt
    const position = row % 2 === 0 ? index % COLUMNS : inRow - 1 - (index % COLUMNS);
    const left = (width - inRow * cellWidth) / 2 + position * cellWidth + (cellWidth - size) / 2;
    const y = top + row * cellHeight + (cellHeight - size) / 2 + (index % 2 === 0 ? -1 : 1) * size * 0.03;
    return { left, top: y, pinX: left + size / 2, pinY: y + size * 0.05 };
  });

  const threads = spots.slice(1).map((spot, index) => {
    const from = spots[index];
    const dx = spot.pinX - from.pinX;
    const dy = spot.pinY - from.pinY;
    const length = Math.hypot(dx, dy);
    const line = (
      <View
        key={notes[index].key}
        pointerEvents="none"
        style={[
          styles.thread,
          {
            width: length,
            left: (from.pinX + spot.pinX) / 2 - length / 2,
            top: (from.pinY + spot.pinY) / 2 - 0.75,
            transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
          },
        ]}
      />
    );
    // Beim Zeilenwechsel läuft der Faden hinter den Zetteln, sonst streicht er den Text durch
    return { line, behind: Math.abs(dy) > size * 0.5 };
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {threads.filter((thread) => thread.behind).map((thread) => thread.line)}
      {notes.map((note, index) => (
        <View key={note.key} style={{ position: 'absolute', left: spots[index].left, top: spots[index].top }}>
          <StickOn angle={tilt(index)} delay={index * 90} still={still}>
            {onOpen ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${note.label}: ${note.value}`}
                accessibilityHint="Zeigt den Zettel groß"
                onPress={() => onOpen(index)}>
                <MiniPostIt note={note} size={size} color={paperColor(index)} />
              </Pressable>
            ) : (
              <MiniPostIt note={note} size={size} color={paperColor(index)} />
            )}
          </StickOn>
        </View>
      ))}
      {threads.filter((thread) => !thread.behind).map((thread) => thread.line)}
    </View>
  );
}

const styles = StyleSheet.create({
  introText: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  introTitle: {
    fontFamily: Fonts.hand,
    color: '#2b1745',
    textAlign: 'center',
  },
  introName: {
    fontFamily: Fonts.black,
    color: '#2b1745',
    textAlign: 'center',
  },
  thread: {
    position: 'absolute',
    height: 1.5,
    backgroundColor: THREAD,
  },
});
