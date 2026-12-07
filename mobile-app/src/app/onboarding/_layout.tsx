import { Stack } from 'expo-router';
import React from 'react';
import { AuthFrame } from '@/layout/AuthFrame';
import { useColors } from '@/store/AppStore';

export default function OnboardingLayout() {
  const c = useColors();
  return (
    <AuthFrame>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, gestureEnabled: false }} />
    </AuthFrame>
  );
}
