import type { ComponentProps } from 'react';
import type { Stack } from 'expo-router';

import { Colors, Fonts } from '@/constants/theme';

type StackOptions = NonNullable<ComponentProps<typeof Stack>['screenOptions']>;

/** Kopfzeile im PWA-Stil: schwarz, weiße Futura Black. */
export const pwaStackOptions = {
  headerTintColor: Colors.dark.text,
  headerTitleStyle: { color: Colors.dark.text, fontFamily: Fonts.black },
  headerLargeTitleStyle: { color: Colors.dark.text, fontFamily: Fonts.black },
  headerBackTitleStyle: { fontFamily: Fonts.light },
  headerStyle: { backgroundColor: Colors.dark.background },
  headerShadowVisible: false,
  contentStyle: { backgroundColor: Colors.dark.background },
} satisfies StackOptions;
