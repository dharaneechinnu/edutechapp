import { AtkinsonHyperlegibleMono_400Regular, AtkinsonHyperlegibleMono_600SemiBold } from '@expo-google-fonts/atkinson-hyperlegible-mono';
import {
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_500Medium,
  AtkinsonHyperlegibleNext_600SemiBold,
  AtkinsonHyperlegibleNext_700Bold,
  AtkinsonHyperlegibleNext_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/atkinson-hyperlegible-next';
import { Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Toast } from '@/components/ui';
import { Sidebar } from '@/layout/Sidebar';
import { TABLET, useLayout } from '@/layout/useLayout';
import { useWebShortcuts } from '@/layout/useWebShortcuts';
import { MentorButton } from '@/mentor/MentorButton';
import { MentorProvider } from '@/mentor/MentorProvider';
import { MessagesProvider } from '@/messages/MessageHost';
import { AppProvider, useApp } from '@/store/AppStore';
import { ContentProvider } from '@/store/ContentStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Focus screens (sign-in, onboarding, practice and its result) stay full-window, without the desktop sidebar.
const NO_SIDEBAR = new Set(['(auth)', 'onboarding', 'exercise', 'result']);

function Shell() {
  const { colors, isDark, state } = useApp();
  const [fontsLoaded] = useFonts({
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_500Medium,
    AtkinsonHyperlegibleNext_600SemiBold,
    AtkinsonHyperlegibleNext_700Bold,
    AtkinsonHyperlegibleNext_800ExtraBold,
    AtkinsonHyperlegibleMono_400Regular,
    AtkinsonHyperlegibleMono_600SemiBold,
  });
  const ready = fontsLoaded && state.hydrated;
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
      </Stack>
      </View>
      </View>
      <MentorButton />
      </MessagesProvider>
      </MentorProvider>
      <Toast />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <ContentProvider>
          <Shell />
        </ContentProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
