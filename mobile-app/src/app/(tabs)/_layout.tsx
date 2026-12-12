import { Feather } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { router } from '@/lib/router';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt, type IconName } from '@/components/ui';
import { useLayout } from '@/layout/useLayout';
import { useApp } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { brand, dark, font } from '@/theme/tokens';

const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: 'home', label: 'Route', icon: 'navigation' },
  { name: 'courses', label: 'Courses', icon: 'book-open' },
  { name: 'reels', label: 'Reels', icon: 'film' },
  { name: 'settings', label: 'Me', icon: 'user' },
];

type BarProps = { state: { index: number; routes: { name: string; key: string }[] }; navigation: { navigate: (name: string) => void } };

function TabBar({ state, navigation }: BarProps) {
  const { colors } = useApp();
  const { exercises } = useContent();
  const practice = exercises.find((e) => e.status !== 'Done') ?? exercises[0];
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index]?.name;
  // Reels is a full-screen video feed, so the bar turns black there, like the feed it sits under.
  const onReels = current === 'reels';
  const c = onReels ? { ...dark, navBg: '#000000', lineSoft: '#000000', primaryText: '#FFFFFF', muted: 'rgba(255,255,255,0.62)', text: '#FFFFFF' } : colors;

  const item = (t: (typeof TABS)[number]) => {
    const active = current === t.name;
    return (
      <Pressable
        key={t.name}
        onPress={() => navigation.navigate(t.name)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={t.label}
        style={{ flex: 1, alignItems: 'center', paddingTop: 4, gap: 2 }}
      >
        <View style={{ position: 'absolute', top: -1, width: active ? 28 : 0, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: onReels ? '#FFFFFF' : brand.primary }} />
        <View style={{ height: 30, justifyContent: 'center' }}>
          <Feather name={t.icon} size={22} color={active ? c.primaryText : c.muted} />
        </View>
        <Txt variant="caption" color={active ? c.primaryText : c.muted} style={{ fontSize: 11, fontFamily: font.bold }}>{t.label}</Txt>
      </Pressable>
    );
  };

  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.navBg, borderTopWidth: 1, borderTopColor: c.lineSoft, paddingBottom: Math.max(insets.bottom, 10), height: 62 + Math.max(insets.bottom, 10) }}>
      {item(TABS[0])}
      {item(TABS[1])}
      <Pressable
        onPress={() => (practice ? router.push(`/exercise/${practice.id}`) : router.navigate('/courses'))}
        accessibilityRole="button"
        accessibilityLabel={practice ? `Practise: ${practice.title}` : 'Practise'}
        style={{ flex: 1, alignItems: 'center', paddingTop: 4, gap: 2 }}
      >
        {({ pressed }) => (
          <>
            <View style={{ width: 52, height: 30, borderRadius: 10, backgroundColor: brand.route, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 }}>
              <Feather name="zap" size={20} color="#FFFFFF" />
            </View>
            <Txt variant="caption" color={c.text} style={{ fontSize: 11, fontFamily: font.bold }}>Practise</Txt>
          </>
        )}
      </Pressable>
      {item(TABS[2])}
      {item(TABS[3])}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...(props as unknown as BarProps)} />}>
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />
      ))}
      {/* Old /library links redirect to Courses; the screen is not a tab of its own. */}
      <Tabs.Screen name="library" options={{ href: null }} />
    </Tabs>
  );
}
