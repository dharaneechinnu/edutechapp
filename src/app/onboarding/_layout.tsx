import { Stack } from 'expo-router';
import React from 'react';
import { useColors } from '@/store/AppStore';

export default function OnboardingLayout() {
  const c = useColors();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, gestureEnabled: false }} />;
}
