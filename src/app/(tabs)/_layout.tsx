import { Feather } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt, type IconName } from '@/components/ui';
import { useLayout } from '@/layout/useLayout';
import { useApp } from '@/store/AppStore';
import { brand, dark, font } from '@/theme/tokens';

const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: 'home', label: 'Home', icon: 'home' },
  { name: 'library', label: 'Library', icon: 'book-open' },
  { name: 'reels', label: 'Reels', icon: 'film' },
  { name: 'settings', label: 'Settings', icon: 'settings' },
];

type BarProps = { state: { index: number; routes: { name: string; key: string }[] }; navigation: { navigate: (name: string) => void } };

function TabBar({ state, navigation }: BarProps) {
  const { colors } = useApp();
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index]?.name;
  const { wide } = useLayout();
  // On wide windows the sidebar in the root layout is the navigation.
  if (wide) return null;
  // Reels is a full-screen dark feed, so the bar goes dark there too.
  const c = current === 'reels' ? dark : colors;

  const item = (t: (typeof TABS)[number]) => {
    const active = current === t.name;
    return (
      <Pressable
        key={t.name}
        onPress={() => navigation.navigate(t.name)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={t.label}
        style={{ flex: 1, alignItems: 'center', paddingTop: 10, gap: 4 }}
      >
        <View style={{ position: 'absolute', top: -1, width: active ? 28 : 0, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: brand.primary }} />
        <Feather name={t.icon} size={22} color={active ? c.primaryText : c.muted} />
        <Txt variant="caption" color={active ? c.primaryText : c.muted} style={{ fontSize: 11, fontFamily: font.bold }}>{t.label}</Txt>
      </Pressable>
    );
  };

  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.navBg, borderTopWidth: 1, borderTopColor: c.lineSoft, paddingBottom: Math.max(insets.bottom, 10), height: 62 + Math.max(insets.bottom, 10) }}>
      {item(TABS[0])}
      {item(TABS[1])}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Pressable
          onPress={() => router.push('/exercise/cpp')}
          accessibilityRole="button"
          accessibilityLabel="Practise now"
          style={({ pressed }) => ({
            marginTop: -22,
            width: 62,
            height: 62,
            borderRadius: 22,
            borderWidth: 4,
            borderColor: c.bg,
            backgroundColor: brand.primary,
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ scale: pressed ? 0.94 : 1 }],
            shadowColor: brand.primary,
            shadowOpacity: 0.35,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 8 },
            elevation: 6,
          })}
        >
          <Feather name="zap" size={24} color="#FFFFFF" />
        </Pressable>
      </View>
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
    </Tabs>
  );
}
