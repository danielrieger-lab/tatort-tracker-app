import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { RING_INNER, RING_IRIS, RING_OUTER } from '@/constants/avatar';

type Props = {
  /** Durchmesser des äußeren Kreises */
  size: number;
  avatar: string | null;
  /** Füllfarbe des mittleren Kreises, wenn kein Profilbild da ist */
  fill: string;
  lineWidth?: number;
};

/** Die drei Tatort-Kreise mit dem Profilbild im mittleren Kreis, in beliebiger Größe. */
export function TatortRings({ size, avatar, fill, lineWidth = 3 }: Props) {
  const inner = (size * RING_INNER) / RING_OUTER;
  const iris = (size * RING_IRIS) / RING_OUTER;
  const circle = (d: number) => ({ width: d, height: d, borderRadius: d / 2, borderWidth: lineWidth });

  return (
    <View style={[styles.box, { width: size, height: size }]} pointerEvents="none">
      <View style={[styles.ring, circle(size)]} />
      <View style={[styles.ring, circle(inner), styles.clip, { backgroundColor: fill }]}>
        {avatar && <Image source={{ uri: avatar }} style={styles.fill} contentFit="cover" />}
      </View>
      <View style={[styles.ring, circle(iris)]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderColor: '#ffffff',
  },
  clip: {
    overflow: 'hidden',
  },
  fill: {
    width: '100%',
    height: '100%',
  },
});
