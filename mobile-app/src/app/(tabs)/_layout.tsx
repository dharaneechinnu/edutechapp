import { Tabs } from 'expo-router';
import React from 'react';
import { TabBar } from '@/components/TabBar';
import { useReducedMotion } from '@/components/ui';
import { useContent } from '@/store/ContentStore';

// Profile and settings open from the top bar's avatar (and the desktop sidebar), so they are not a tab.
const TABS: { name: string; label: string }[] = [
  { name: 'home', label: 'Home' },
  { name: 'courses', label: 'Courses' },
  { name: 'reels', label: 'Reels' },
  { name: 'games', label: 'Games' },
];

type BarProps = React.ComponentProps<typeof TabBar>;

export default function TabsLayout() {
  const { flag } = useContent();
  const reduced = useReducedMotion();
  const gamesOn = flag('games', true);
  return (
    // Screens slide a short way toward the tab you chose; Reduce Motion switches that off.
    <Tabs screenOptions={{ headerShown: false, animation: reduced ? 'none' : 'shift' }} tabBar={(props) => <TabBar {...(props as unknown as BarProps)} />}>
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label, ...(t.name === 'games' && !gamesOn ? { href: null } : null) }} />
      ))}
      {/* Old /library links redirect to Courses; the screen is not a tab of its own. */}
      <Tabs.Screen name="library" options={{ href: null }} />
    </Tabs>
  );
}
