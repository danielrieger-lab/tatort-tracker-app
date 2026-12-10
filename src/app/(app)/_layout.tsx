import { Tabs } from 'expo-router/js-tabs';

import { PwaTabBar } from '@/components/pwa-tab-bar';

export default function AppTabsLayout() {
  return (
    <Tabs tabBar={(props) => <PwaTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="(episodes)" options={{ title: 'Episoden' }} />
      <Tabs.Screen name="social" options={{ title: 'Social' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil' }} />
    </Tabs>
  );
}
