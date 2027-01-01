import { Image } from 'expo-image';
import { Image as NativeImage, StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTeamImage } from '@/lib/team-images';
import type { WrappedNote } from '@/lib/wrapped';

/** Zettelfarben: Gelb, Rosa, Hellblau, Flieder */
const PAPERS = ['#ffe873', '#ffb3c7', '#a9dcf5', '#d9bff5'];
const INK = '#2b1745';
const PIN = '#d5202f';
const TEAM_IMAGE_RATIO = 1600 / 1131;

export const paperColor = (index: number) => PAPERS[index % PAPERS.length];

/** Schriftgröße, bei der das längste Wort in die Zeile und der Text in die Zeilenzahl passt. */
function fitFont(text: string, width: number, max: number, maxLines: number) {
  const charWidth = 0.4; // mittlere Zeichenbreite der Handschrift im Verhältnis zur Schriftgröße
  const longest = Math.max(...text.split(/[\s-]+/).map((word) => word.length), 1);
  return Math.min(max, width / (longest * charWidth), (width * maxLines * 0.8) / (text.length * charWidth));
}

type PaperProps = { size: number; height?: number; color: string; children: React.ReactNode };

/** Leerer Zettel mit Reißzwecke, Schatten und Klebestreifen-Schattierung. */
export function Paper({ size, height = size, color, children }: PaperProps) {
  const pin = size * 0.065;
  return (
    <View style={[styles.paper, { width: size, height, backgroundColor: color, padding: size * 0.08 }]}>
      <View style={[styles.glue, { height: height * 0.16 }]} />
      <View
        style={[styles.pin, { width: pin, height: pin, borderRadius: pin / 2, top: pin * 0.5, left: size / 2 - pin / 2 }]}
      />
      {children}
    </View>
  );
}

type PostItProps = {
  note: WrappedNote;
  size: number;
  color: string;
  /** Teambild so laden, dass es sich auf Android abfotografieren lässt */
  forCapture?: boolean;
  onImageReady?: () => void;
};

/** Ein Zettel des Rückblicks in voller Größe. */
export function PostIt({ note, size, color, forCapture, onImageReady }: PostItProps) {
  const image = useTeamImage(note.team);
  const inner = size * 0.84;
  const valueSize = fitFont(note.value, inner, size * 0.2, 3);

  return (
    <View accessible accessibilityLabel={[note.label, note.value, splitText(note), ...note.lines].filter(Boolean).join('. ')}>
      <Paper size={size} color={color}>
        <Text allowFontScaling={false} style={[styles.label, { fontSize: size * 0.05, lineHeight: size * 0.065, marginTop: size * 0.05 }]}>
          {note.label}
        </Text>
        <View style={styles.middle}>
          {image && forCapture ? (
            <NativeImage
              source={image}
              fadeDuration={0}
              onLoad={onImageReady}
              onError={onImageReady}
              style={{ width: inner, aspectRatio: TEAM_IMAGE_RATIO }}
            />
          ) : image ? (
            <Image source={image} style={{ width: inner, aspectRatio: TEAM_IMAGE_RATIO }} contentFit="cover" />
          ) : (
            <Text
              allowFontScaling={false}
              numberOfLines={3}
              style={[styles.hand, styles.value, { fontSize: valueSize, lineHeight: valueSize * 1.05 }]}>
              {note.value}
            </Text>
          )}
          {note.split && <SplitBar split={note.split} size={size} />}
        </View>
        {note.lines.map((line) => (
          <Text
            key={line}
            allowFontScaling={false}
            numberOfLines={2}
            style={[styles.hand, { fontSize: size * 0.075, lineHeight: size * 0.085 }]}>
            {line}
          </Text>
        ))}
      </Paper>
    </View>
  );
}

/** Kleiner Zettel für die Ermittlerwand am Ende. */
export function MiniPostIt({ note, size, color }: { note: WrappedNote; size: number; color: string }) {
  const valueSize = fitFont(note.value, size * 0.84, size * 0.19, 3);
  return (
    <Paper size={size} color={color}>
      <Text
        allowFontScaling={false}
        numberOfLines={2}
        style={[styles.label, { fontSize: size * 0.085, lineHeight: size * 0.105, marginTop: size * 0.07 }]}>
        {note.label}
      </Text>
      <View style={styles.middle}>
        <Text
          allowFontScaling={false}
          numberOfLines={3}
          style={[styles.hand, styles.value, { fontSize: valueSize, lineHeight: valueSize * 1.05 }]}>
          {note.value}
        </Text>
      </View>
    </Paper>
  );
}

function splitText(note: WrappedNote) {
  return note.split ? `${note.split.left} neu, ${note.split.right} älter` : null;
}

function SplitBar({ split, size }: { split: { left: number; right: number }; size: number }) {
  const text = [styles.hand, { fontSize: size * 0.085, lineHeight: size * 0.1 }];
  return (
    <View style={{ width: '100%', marginTop: size * 0.05 }}>
      <View style={[styles.bar, { height: size * 0.07 }]}>
        <View style={{ flex: split.left, backgroundColor: PIN }} />
        <View style={{ flex: split.right, backgroundColor: INK }} />
      </View>
      <View style={styles.barLabels}>
        <Text allowFontScaling={false} style={[text, { color: PIN }]}>
          {split.left} neu
        </Text>
        <Text allowFontScaling={false} style={text}>
          {split.right} älter
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  paper: {
    borderRadius: 2,
    boxShadow: '0 10px 18px rgba(0, 0, 0, 0.35)',
  },
  glue: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
  },
  pin: {
    position: 'absolute',
    backgroundColor: PIN,
    boxShadow: '1px 3px 3px rgba(0, 0, 0, 0.4)',
  },
  label: {
    fontFamily: Fonts.black,
    color: INK,
    textAlign: 'center',
  },
  middle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hand: {
    fontFamily: Fonts.hand,
    color: INK,
    textAlign: 'center',
  },
  value: {
    // volle Breite, sonst schneidet die schräge Schrift am letzten Buchstaben ab
    alignSelf: 'stretch',
  },
  bar: {
    flexDirection: 'row',
    borderRadius: 2,
    overflow: 'hidden',
  },
  barLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
