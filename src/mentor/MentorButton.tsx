import { Feather } from '@expo/vector-icons';
import { usePathname } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayout } from '@/layout/useLayout';
import { brand } from '@/theme/tokens';
import { screenOf, useMentor } from './MentorProvider';

// Space to keep clear at the bottom: the tab bar on main tabs, the action bar on course and note screens.
const TAB_SCREENS = new Set(['home', 'library', 'settings']);
const BAR_SCREENS = new Set(['course', 'note']);

/**
 * The floating "ask your mentor" button, bottom-right, on the screens the CMS picks.
 * Hidden on Reels (it would cover the like/comment rail), during practice and activities, and while signing in.
 */
export function MentorButton() {
  const { info, available, open } = useMentor();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { key } = screenOf(pathname);
  const show = available && !!key && (info?.screens ?? []).includes(key);
  const scale = useState(() => new Animated.Value(0))[0];
  const { wide } = useLayout();

  useEffect(() => {
    Animated.spring(scale, { toValue: show ? 1 : 0, useNativeDriver: true, friction: 7 }).start();
  }, [show, scale]);

  if (!show && !info) return null;
  // Wide windows have no tab bar, and the course and note action bars sit in the content column.
  const bottom = wide ? (key && BAR_SCREENS.has(key) ? 104 : 28) : key && TAB_SCREENS.has(key) ? 62 + Math.max(insets.bottom, 10) + 14 : key && BAR_SCREENS.has(key) ? insets.bottom + 96 : insets.bottom + 20;

  return (
    <Animated.View pointerEvents={show ? 'box-none' : 'none'} style={{ position: 'absolute', right: wide ? 28 : 16, bottom, transform: [{ scale }], zIndex: 40, elevation: 10 }}>
      <Pressable
        onPress={() => open()}
        accessibilityRole="button"
        accessibilityLabel={`Ask ${info?.name ?? 'your mentor'}, your AI coding mentor`}
        style={({ pressed }) => ({
          width: 58,
          height: 58,
          borderRadius: 20,
          backgroundColor: brand.purple,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.85 : 1,
          shadowColor: brand.purple,
          shadowOpacity: 0.35,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
        })}
      >
        <Feather name="message-circle" size={25} color="#FFFFFF" />
        <Feather name="zap" size={12} color={brand.orangeBright} style={{ position: 'absolute', top: 11, right: 11 }} />
      </Pressable>
    </Animated.View>
  );
}
