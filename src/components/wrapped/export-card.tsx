import { Image, StyleSheet, Text, View } from 'react-native';

import { Paper, paperColor, PostIt } from '@/components/wrapped/post-it';
import { INNER_RING, IntroText, LOGO, LOGO_CENTER, LOGO_RING, tilt, Wall, WALL } from '@/components/wrapped/wall';
import { Fonts } from '@/constants/theme';
import type { Wrapped } from '@/lib/wrapped';

/** Hochformat wie bei Storys */
export const CARD_RATIO = 16 / 9;

/** Karten in der Reihenfolge des Rückblicks: Auftakt, Zettel, Ermittlerwand. */
export const cardCount = (wrapped: Wrapped) => wrapped.notes.length + 2;

export function cardTitle(wrapped: Wrapped, index: number) {
  if (index === 0) return 'Auftakt';
  return wrapped.notes[index - 1]?.label ?? 'Endkarte';
}

type Props = {
  wrapped: Wrapped;
  displayName: string;
  index: number;
  width: number;
  /** Logo oder Teambild der Karte ist da (oder lässt sich nicht laden) */
  onImageReady?: () => void;
};

/**
 * Eine Karte des Rückblicks als unbewegtes Bild, zum Exportieren und als Vorschau.
 * Die Bilder kommen hier von React Native statt expo-image: Dessen Hardware-Bitmaps
 * lassen sich auf Android nicht abfotografieren.
 */
export function ExportCard({ wrapped, displayName, index, width, onImageReady }: Props) {
  const height = width * CARD_RATIO;
  const note = wrapped.notes[index - 1];
  const isIntro = index === 0;

  const noteSize = width * 0.84;
  const logoSize = width;
  const centerY = isIntro ? height * 0.37 : height * 0.5;
  const ring = isIntro ? logoSize * LOGO_RING : note ? noteSize * 1.18 : height * 1.2;

  return (
    <View style={[styles.card, { width, height }]} pointerEvents="none">
      <View style={[styles.line, { left: 0, right: 0, top: centerY - 0.5, height: 1 }]} />
      <View style={[styles.line, { top: 0, bottom: 0, left: width / 2 - 0.5, width: 1 }]} />
      {[ring, ring * INNER_RING].map((d) => (
        <View
          key={d}
          style={[styles.ring, { width: d, height: d, borderRadius: d / 2, left: width / 2 - d / 2, top: centerY - d / 2 }]}
        />
      ))}

      {isIntro && (
        <>
          <Image
            source={LOGO}
            fadeDuration={0}
            onLoad={onImageReady}
            onError={onImageReady}
            style={{
              position: 'absolute',
              width: logoSize,
              height: logoSize,
              left: width / 2 - logoSize * LOGO_CENTER.x,
              top: centerY - logoSize * LOGO_CENTER.y,
            }}
          />
          <View style={[styles.centered, { top: height * 0.6 }]}>
            <View style={{ transform: [{ rotate: '-4deg' }] }}>
              <Paper size={width * 0.64} height={width * 0.46} color={paperColor(0)}>
                <IntroText wrapped={wrapped} displayName={displayName} size={width * 0.64} />
              </Paper>
            </View>
          </View>
        </>
      )}

      {note && (
        <View style={[styles.centered, { top: centerY - noteSize / 2 }]}>
          <View style={{ transform: [{ rotate: `${tilt(index)}deg` }] }}>
            <PostIt note={note} size={noteSize} color={paperColor(index - 1)} forCapture onImageReady={onImageReady} />
          </View>
        </View>
      )}

      {!isIntro && !note && (
        <>
          <Text
            allowFontScaling={false}
            style={[styles.title, { top: height * 0.045, fontSize: width * 0.062, lineHeight: width * 0.08 }]}>
            {displayName ? `${displayName} · ` : ''}
            {wrapped.title}
          </Text>
          <Wall wrapped={wrapped} width={width} top={height * 0.11} height={height * 0.8} still />
        </>
      )}

      <Text
        allowFontScaling={false}
        style={[styles.title, { bottom: height * 0.035, fontSize: width * 0.036, lineHeight: width * 0.05 }]}>
        Tatort Tracker · Wrapped {wrapped.title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    backgroundColor: WALL,
  },
  line: {
    position: 'absolute',
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  ring: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.85)',
  },
  centered: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  title: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: Fonts.black,
    color: '#ffffff',
    // verdeckt die senkrechte Linie hinter dem Text
    backgroundColor: WALL,
  },
});
