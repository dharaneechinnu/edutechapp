import { Doto_900Black } from '@expo-google-fonts/doto';
import {
  MuktaMalar_400Regular,
  MuktaMalar_500Medium,
  MuktaMalar_600SemiBold,
  MuktaMalar_700Bold,
  MuktaMalar_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/mukta-malar';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeTransition } from '@/components/ThemeTransition';
import { Toast } from '@/components/ui';
import { MessagesProvider } from '@/messages/MessageHost';
import { AppProvider, useApp } from '@/store/AppStore';
import { ContentProvider } from '@/store/ContentStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Shell() {
  const { colors, isDark, state } = useApp();
  const [fontsLoaded, fontError] = useFonts({
    MuktaMalar_400Regular,
    MuktaMalar_500Medium,
    MuktaMalar_600SemiBold,
    MuktaMalar_700Bold,
    MuktaMalar_800ExtraBold,
    Doto_900Black,
  });
  // A font that fails to load falls back to the system face instead of a blank screen.
  const ready = (fontsLoaded || !!fontError) && state.hydrated;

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
      <MessagesProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="player/[id]" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="exercise/[id]" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="result" options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack>
      </MessagesProvider>
      <ThemeTransition isDark={isDark} bg={colors.bg} />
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
