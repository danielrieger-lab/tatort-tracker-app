import { Stack } from 'expo-router';

import { pwaStackOptions } from '@/constants/header';

export default function EpisodesLayout() {
  return (
    <Stack screenOptions={pwaStackOptions}>
      <Stack.Screen name="index" options={{ title: 'Episoden', headerShown: false }} />
      <Stack.Screen name="episode/[id]" options={{ title: '' }} />
    </Stack>
  );
}
