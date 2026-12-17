import { Doto_900Black } from '@expo-google-fonts/doto';
import {
  MuktaMalar_400Regular,
  MuktaMalar_500Medium,
  MuktaMalar_600SemiBold,
  MuktaMalar_700Bold,
  MuktaMalar_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/mukta-malar';
import { Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BadgeCelebration } from '@/components/BadgeCelebration';
import { ThemeTransition } from '@/components/ThemeTransition';
import { Toast } from '@/components/ui';
import { Sidebar } from '@/layout/Sidebar';
import { TABLET, useLayout } from '@/layout/useLayout';
import { useWebShortcuts } from '@/layout/useWebShortcuts';
import { MentorButton } from '@/mentor/MentorButton';
import { MentorProvider } from '@/mentor/MentorProvider';
import { MessagesProvider } from '@/messages/MessageHost';
import { FlagsProvider, useFlags } from '@/flags/FlagsStore';
import { AppProvider, useApp } from '@/store/AppStore';
import { ContentProvider } from '@/store/ContentStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Focus screens (sign-in, onboarding, practice and its result) stay full-window, without the desktop sidebar.
const NO_SIDEBAR = new Set(['(auth)', 'onboarding', 'exercise', 'result']);

function Shell() {
  const { colors, isDark, state } = useApp();
  const flags = useFlags();
  const [fontsLoaded, fontError] = useFonts({
    MuktaMalar_400Regular,
    MuktaMalar_500Medium,
    MuktaMalar_600SemiBold,
    MuktaMalar_700Bold,
    MuktaMalar_800ExtraBold,
    Doto_900Black,
  });
  // A font that fails to load falls back to the system face instead of a blank screen.
  // Flags: the saved copy, or on a first install the server's answer (waits 3s at most).
  const ready = (fontsLoaded || !!fontError) && state.hydrated && flags.ready;
  const { wide, full } = useLayout();
  const segments = useSegments() as string[];
  const signedIn = segments.length > 0 && !NO_SIDEBAR.has(segments[0]);
  const sidebar = wide && signedIn;
  useWebShortcuts(signedIn);
  // Screens that draw their own layout (no <Screen>) get a centred reading column on wide windows.
  // Padding (not maxWidth) so the screen still fills the window and its edges match the page background.
  const { width } = useLayout();
  const free = width - (sidebar ? (full ? 248 : 76) : 0);
  const column = (max: number) => (wide || width >= TABLET ? { backgroundColor: colors.bg, paddingHorizontal: Math.max(0, (free - max) / 2) } : { backgroundColor: colors.bg });

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {});
  }, [colors.bg]);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <MentorProvider>
      <MessagesProvider>
      <View style={{ flex: 1, flexDirection: 'row' }}>
      {sidebar ? <Sidebar full={full} /> : null}
      <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="player/[id]" options={{ animation: 'slide_from_bottom', contentStyle: column(1080) }} />
        <Stack.Screen name="note/[id]" options={{ contentStyle: column(820) }} />
        <Stack.Screen name="search" options={{ contentStyle: column(960) }} />
        <Stack.Screen name="exercise/[id]" options={{ animation: 'slide_from_bottom', gestureEnabled: false, contentStyle: column(820) }} />
        <Stack.Screen name="result" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="mentor" options={{ animation: 'slide_from_bottom', contentStyle: column(820) }} />
        <Stack.Screen name="settings" />
      </Stack>
      </View>
      </View>
      <MentorButton />
      </MessagesProvider>
      </MentorProvider>
      <ThemeTransition isDark={isDark} bg={colors.bg} />
      <Toast />
      <BadgeCelebration />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <FlagsProvider>
          <ContentProvider>
            <Shell />
          </ContentProvider>
        </FlagsProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
