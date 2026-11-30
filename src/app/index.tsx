import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { LogoMark, Txt } from '@/components/ui';
import { useApp } from '@/store/AppStore';
import { brand, dark } from '@/theme/tokens';

// Branded splash: shows the logo briefly, then routes to the right place.
export default function Splash() {
  const { state, isDark } = useApp();
  const pop = useState(() => new Animated.Value(0))[0];
  const bar = useState(() => new Animated.Value(0))[0];

  const next = () => {
    if (!state.signedIn) router.replace('/login');
    else if (!state.onboarded) router.replace('/onboarding');
    else router.replace('/home');
  };

  useEffect(() => {
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, bounciness: 10 }).start();
    Animated.timing(bar, { toValue: 1, duration: 1600, useNativeDriver: false }).start();
    const t = setTimeout(next, 1800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Pressable onPress={next} accessibilityLabel="Curiomate. Continue" style={{ flex: 1, backgroundColor: isDark ? dark.bg : brand.primary, alignItems: 'center', justifyContent: 'center', gap: 22 }}>
      <Animated.View style={{ transform: [{ scale: pop }], shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 8 }}>
        <LogoMark size={96} inverted={!isDark} />
      </Animated.View>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Txt variant="display" color="#FFFFFF" style={{ fontSize: 40, lineHeight: 46 }}>Curiomate</Txt>
        <Txt variant="body" color="rgba(255,255,255,0.85)">Stay curious. Learn tech.</Txt>
      </View>
      <View style={{ position: 'absolute', bottom: 80, width: 150, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
        <Animated.View style={{ height: 4, backgroundColor: '#FFFFFF', width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
      </View>
    </Pressable>
  );
}
