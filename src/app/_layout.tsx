import '@/global.css';

import { DarkTheme, DefaultTheme, Tabs, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { startInstallId } from '@/state/install-id-store';
import { useDayOpener } from '@/state/log-store';
import { repository } from '@/storage/async-storage-repository';

type TabDef = { name: string; title: string; testID: string };

const TABS: readonly TabDef[] = [
  { name: 'index', title: 'Today', testID: 'tab-today' },
  { name: 'log', title: 'Log', testID: 'tab-log' },
  { name: 'shop', title: 'Shop', testID: 'tab-shop' },
  { name: 'profile', title: 'Profile', testID: 'tab-profile' },
];

export default function TabLayout() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Colors[scheme];
  useEffect(() => {
    // First launch generates and saves the install id; later launches reuse it.
    startInstallId(repository).catch((err) => console.error('install id failed', err));
  }, []);
  // Loads the event log, saves today's quest set (and the week's mission) on open and at local midnight.
  useDayOpener();
  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.text,
          tabBarInactiveTintColor: colors.textSecondary,
          tabBarStyle: { backgroundColor: colors.background },
          // No icon set ships without new deps; labels only for now.
          tabBarIconStyle: { display: 'none' },
        }}>
        {TABS.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{ title: tab.title, tabBarButtonTestID: tab.testID }}
          />
        ))}
      </Tabs>
    </ThemeProvider>
  );
}
