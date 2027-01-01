import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { Colors, Fonts } from '@/constants/theme';
import { SessionProvider, useSession } from '@/providers/session-provider';

SplashScreen.preventAutoHideAsync();

const light = { fontFamily: Fonts.light, fontWeight: 'normal' } as const;
const black = { fontFamily: Fonts.black, fontWeight: 'normal' } as const;

// Navigationsthema im PWA-Design: schwarz, weiß, Futura
const PwaTheme: Theme = {
  dark: true,
  colors: {
    ...DarkTheme.colors,
    primary: Colors.dark.text,
    background: Colors.dark.background,
    card: Colors.dark.background,
    text: Colors.dark.text,
    border: Colors.dark.border,
  },
  fonts: { regular: light, medium: black, bold: black, heavy: black },
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [Fonts.black]: require('@/assets/fonts/FuturaBlack.ttf'),
    [Fonts.light]: require('@/assets/fonts/FuturaLight.ttf'),
    [Fonts.hand]: require('@expo-google-fonts/caveat/700Bold/Caveat_700Bold.ttf'),
  });

  return (
    <ThemeProvider value={PwaTheme}>
      <StatusBar style="light" />
      <KeyboardProvider>
        <SessionProvider>
          <RootNavigator fontsReady={fontsLoaded || !!fontError} />
        </SessionProvider>
      </KeyboardProvider>
    </ThemeProvider>
  );
}

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { session, isLoading } = useSession();
  const ready = fontsReady && !isLoading;

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
    }
  }, [ready]);

  if (!ready) {
    return null;
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.dark.background } }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}
