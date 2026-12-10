import { Image } from 'expo-image';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/use-theme';

const ICONS: Record<string, number> = {
  '(episodes)': require('@/assets/images/nav/episodes.svg'),
  social: require('@/assets/images/nav/social.svg'),
  profile: require('@/assets/images/nav/profile.svg'),
};

const PILL_HEIGHT = 72; // 12 + 48 + 12
const MIN_BOTTOM = 18;

// Apple-Glasoptik (Liquid Glass) nur auf iOS 26+, sonst die volle Farbe der PWA.
const GLASS_AVAILABLE = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

/** Platz, den Listen unten freilassen müssen, damit die schwebende Leiste nichts verdeckt. */
export function useFloatingTabBarInset() {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, MIN_BOTTOM) + PILL_HEIGHT + 8;
}

/** Schwebende Navigationsleiste im Stil der PWA (Version 2), auf iOS mit Glasoptik. */
export function PwaTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const theme = useTheme();

  const buttons = state.routes.map((route, index) => {
    const focused = index === state.index;
    const label = descriptors[route.key]?.options.title ?? route.name;
    const onPress = () => {
      const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigateToTab(route.key);
    };
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.button, (focused || pressed) && styles.active]}>
        {ICONS[route.name] != null && (
          <Image source={ICONS[route.name]} style={styles.icon} tintColor={theme.navIcon} contentFit="contain" />
        )}
      </Pressable>
    );
  });

  let pill: ReactNode;
  if (GLASS_AVAILABLE) {
    pill = (
      <GlassView
        glassEffectStyle="regular"
        tintColor="rgba(162, 118, 207, 0.65)"
        colorScheme="dark"
        isInteractive
        style={[styles.pill, styles.glass]}
        accessibilityRole="tablist">
        {buttons}
      </GlassView>
    );
  } else {
    pill = (
      <View style={[styles.pill, styles.solid, { backgroundColor: theme.nav }]} accessibilityRole="tablist">
        {buttons}
      </View>
    );
  }

  return (
    <View pointerEvents="box-none" style={[styles.outer, { paddingBottom: Math.max(insets.bottom, MIN_BOTTOM) }]}>
      {pill}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
  },
  pill: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    height: PILL_HEIGHT,
    alignItems: 'center',
    paddingHorizontal: 18,
    borderRadius: 30,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  glass: {
    overflow: 'hidden',
  },
  solid: {
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  button: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: {
    backgroundColor: 'rgba(46, 20, 86, 0.18)',
  },
  icon: {
    width: 30,
    height: 30,
  },
});
