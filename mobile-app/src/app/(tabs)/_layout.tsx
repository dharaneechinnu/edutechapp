import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Tabs } from 'expo-router';
import { router } from '@/lib/router';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabIcon, type TabIconName } from '@/components/TabIcon';
import { Txt, useReducedMotion } from '@/components/ui';
import { useLayout } from '@/layout/useLayout';
import { useApp } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { brand, dark, font } from '@/theme/tokens';

// Profile and settings open from the top bar's avatar (and the desktop sidebar), so they are not a tab.
// Each icon acts out its tab once when the tab is picked (components/TabIcon.tsx).
const TABS: { name: string; label: string; icon: TabIconName }[] = [
  { name: 'home', label: 'Route', icon: 'route' },
  { name: 'courses', label: 'Courses', icon: 'courses' },
  { name: 'reels', label: 'Reels', icon: 'reels' },
  { name: 'games', label: 'Games', icon: 'games' },
];

/** A light tick on phones when the tab changes. The web has no haptics. */
function tick() {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
}

type ItemColors = { on: string; off: string; mark: string };

/**
 * One tab: the icon squeezes a little under the finger, the top tab mark grows out from the middle
 * when the tab turns on, and the icon plays its move. Only transform and opacity animate, so the
 * bar never shifts.
 */
function TabItem({ tab, active, colors, reduced }: { tab: (typeof TABS)[number]; active: boolean; colors: ItemColors; reduced: boolean }) {
  const press = useState(() => new Animated.Value(1))[0];
  const mark = useState(() => new Animated.Value(active ? 1 : 0))[0];
  useEffect(() => {
    if (reduced) {
      mark.setValue(active ? 1 : 0);
      return;
    }
    const a = active
      ? Animated.spring(mark, { toValue: 1, friction: 7, tension: 160, useNativeDriver: true })
      : Animated.timing(mark, { toValue: 0, duration: 120, easing: Easing.in(Easing.quad), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [active, reduced, mark]);
  const squeeze = (to: number) => {
    if (reduced) return;
    Animated.spring(press, { toValue: to, speed: 40, bounciness: 6, useNativeDriver: true }).start();
  };
  return (
    <Pressable
      onPress={() => {
        if (!active) tick();
        router.navigate(`/${tab.name}`);
      }}
      onPressIn={() => squeeze(0.88)}
      onPressOut={() => squeeze(1)}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={tab.label}
      style={{ flex: 1, alignItems: 'center', paddingTop: 4, gap: 2 }}
    >
      <Animated.View style={{ position: 'absolute', top: -1, width: 28, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: colors.mark, opacity: mark, transform: [{ scaleX: mark }] }} />
      <Animated.View style={{ height: 30, justifyContent: 'center', transform: [{ scale: press }] }}>
        <TabIcon name={tab.icon} color={active ? colors.on : colors.off} active={active} reduced={reduced} />
      </Animated.View>
      <Txt variant="caption" color={active ? colors.on : colors.off} style={{ fontSize: 11, fontFamily: font.bold }}>{tab.label}</Txt>
    </Pressable>
  );
}

/**
 * The centre Practise block. It sinks a little under the finger and the bolt gives a quick jolt
 * on the tap, before the exercise opens.
 */
function PractiseButton({ label, textColor, reduced, onPress }: { label: string; textColor: string; reduced: boolean; onPress: () => void }) {
  const press = useState(() => new Animated.Value(1))[0];
  const jolt = useState(() => new Animated.Value(0))[0];
  const squeeze = (to: number) => {
    if (reduced) return;
    Animated.spring(press, { toValue: to, speed: 40, bounciness: 6, useNativeDriver: true }).start();
  };
  const strike = () => {
    if (reduced) return;
    jolt.setValue(0);
    Animated.timing(jolt, { toValue: 1, duration: 300, easing: Easing.linear, useNativeDriver: true }).start();
  };
  return (
    <Pressable
      onPress={() => {
        strike();
        onPress();
      }}
      onPressIn={() => squeeze(0.92)}
      onPressOut={() => squeeze(1)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ flex: 1, alignItems: 'center', paddingTop: 4, gap: 2 }}
    >
      <Animated.View style={{ width: 52, height: 30, borderRadius: 10, backgroundColor: brand.route, alignItems: 'center', justifyContent: 'center', transform: [{ scale: press }] }}>
        <Animated.View
          style={{
            transform: [
              { scale: jolt.interpolate({ inputRange: [0, 0.2, 0.5, 1], outputRange: [1, 1.25, 0.95, 1] }) },
              { rotate: jolt.interpolate({ inputRange: [0, 0.2, 0.4, 0.6, 1], outputRange: ['0deg', '-12deg', '9deg', '-4deg', '0deg'] }) },
            ],
          }}
        >
          <Feather name="zap" size={20} color="#FFFFFF" />
        </Animated.View>
      </Animated.View>
      <Txt variant="caption" color={textColor} style={{ fontSize: 11, fontFamily: font.bold }}>Practise</Txt>
    </Pressable>
  );
}

// Expo Router 58 doesn't always hand custom tab bars a `navigation` object, so taps use the router instead.
type BarProps = { state: { index: number; routes: { name: string; key: string }[] } };

function TabBar({ state }: BarProps) {
  const { colors } = useApp();
  const { exercises, flag } = useContent();
  // Games takes the place the Me tab had. Staff can hide it with the `games` flag in the CMS.
  const gamesOn = flag('games', true);
  const practice = exercises.find((e) => e.status !== 'Done') ?? exercises[0];
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index]?.name;
  // Reels is a full-screen video feed, so the bar turns black there, like the feed it sits under.
  const onReels = current === 'reels';
  const c = onReels ? { ...dark, navBg: '#000000', lineSoft: '#000000', primaryText: '#FFFFFF', muted: 'rgba(255,255,255,0.62)', text: '#FFFFFF' } : colors;

  const reduced = useReducedMotion();
  const itemColors: ItemColors = { on: c.primaryText, off: c.muted, mark: onReels ? '#FFFFFF' : brand.primary };
  const item = (t: (typeof TABS)[number]) => <TabItem key={t.name} tab={t} active={current === t.name} colors={itemColors} reduced={reduced} />;

  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.navBg, borderTopWidth: 1, borderTopColor: c.lineSoft, paddingBottom: Math.max(insets.bottom, 10), height: 62 + Math.max(insets.bottom, 10) }}>
      {item(TABS[0])}
      {item(TABS[1])}
      <PractiseButton
        label={practice ? `Practise: ${practice.title}` : 'Practise'}
        textColor={c.text}
        reduced={reduced}
        onPress={() => (practice ? router.push(`/exercise/${practice.id}`) : router.navigate('/courses'))}
      />
      {item(TABS[2])}
      {gamesOn ? item(TABS[3]) : null}
    </View>
  );
}

export default function TabsLayout() {
  const { flag } = useContent();
  const gamesOn = flag('games', true);
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...(props as unknown as BarProps)} />}>
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label, ...(t.name === 'games' && !gamesOn ? { href: null } : null) }} />
      ))}
      {/* Old /library links redirect to Courses; the screen is not a tab of its own. */}
      <Tabs.Screen name="library" options={{ href: null }} />
    </Tabs>
  );
}
