import '@/global.css';

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { startSettings } from '@/state/app-settings';
import { startTemplates } from '@/state/app-templates';
import { startInstallId } from '@/state/install-id-store';
import { useDayOpener } from '@/state/log-store';
import { repository } from '@/storage/async-storage-repository';

// Root stack: the four tabs live in (tabs)/; full-screen routes (active workout, summary) are
// pushed over them. Hidden tab routes (href: null) are not navigable in SDK 58, hence the stack.
export default function RootLayout() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  useEffect(() => {
    // First launch generates and saves the install id; later launches reuse it.
    startInstallId(repository).catch((err) => console.error('install id failed', err));
    // Reads the saved settings: units (kg until read), companion pick and name (neutral until read).
    startSettings().catch((err) => console.error('settings failed', err));
    // Reads the user-created templates (Log home lists them beside the built-ins).
    startTemplates().catch((err) => console.error('templates failed', err));
  }, []);
  // Loads the event log, saves today's quest set (and the week's mission) on open and at local midnight.
  useDayOpener();
  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="workout" />
        <Stack.Screen name="summary" />
        <Stack.Screen name="template-editor" />
        <Stack.Screen name="history" />
        <Stack.Screen name="companion" />
      </Stack>
    </ThemeProvider>
  );
}
