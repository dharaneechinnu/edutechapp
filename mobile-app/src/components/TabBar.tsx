import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from '@/lib/router';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowMark, CoursesIcon, GamesIcon, HomeIcon, ICON_H, ICON_W, PlayMark, ReelsIcon, RippleMark, type TabIconId } from '@/components/TabIcons';
import { Txt, useReducedMotion } from '@/components/ui';
import { useLayout } from '@/layout/useLayout';
import { useApp } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { brand, dark, font } from '@/theme/tokens';

/**
 * The bottom bar. Tapping a tab slides a marker to it, grows a soft pill behind its icon and plays a short
 * animation on the icon itself: Home's arrow launches, the book flips, the film strip tilts and a play button pops
 * in, the Games target grows while an arrow lands in it. Under Reduce Motion the icon just shows its selected look.
 * Wide windows use the sidebar instead, so the bar is not drawn there.
 */
type Slot = { key: 'home' | 'courses' | 'practise' | 'reels' | 'games'; label: string };

// Expo Router 58 doesn't always hand custom tab bars a `navigation` object, so taps use the router instead.
type BarProps = { state: { index: number; routes: { name: string; key: string }[] } };

const MARKER_W = 28;
const PILL_W = 56;
const PILL_H = 32;

/** 0 → 1 while a tap's animation plays; rests at 1, where every interpolation is back to its neutral look. */
function usePop(reduced: boolean) {
  const pop = useState(() => new Animated.Value(1))[0];
  const play = (ms: number) => {
    if (reduced) return;
    pop.setValue(0);
    Animated.timing(pop, { toValue: 1, duration: ms, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  };
  return { pop, play };
}

function useOn(active: boolean, reduced: boolean) {
  const on = useState(() => new Animated.Value(active ? 1 : 0))[0];
  useEffect(() => {
    Animated.timing(on, { toValue: active ? 1 : 0, duration: reduced ? 0 : 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [active, on, reduced]);
  return on;
}

function Tab({ id, label, active, tint, pill, onPress }: { id: TabIconId; label: string; active: boolean; tint: string; pill: string; onPress: () => void }) {
  const reduced = useReducedMotion();
  const { pop, play } = usePop(reduced);
  const on = useOn(active, reduced);
  const at = (output: (string | number)[], input = [0, 0.55, 1]) => pop.interpolate({ inputRange: input, outputRange: output as number[] });

  // The icon's own motion, one entry per tab.
  const motion = {
    home: { transform: [{ translateX: at([-9, 2, 0]) }, { translateY: at([9, -2, 0]) }, { rotate: at(['-40deg', '8deg', '0deg']) }, { scale: at([0.7, 1.15, 1]) }] },
    courses: { transform: [{ translateY: at([0, -4, 0], [0, 0.4, 1]) }, { scaleX: at([1, 0.55, 1], [0, 0.4, 1]) }] },
    reels: { transform: [{ rotate: at(['-14deg', '5deg', '0deg']) }, { scale: at([0.8, 1.12, 1]) }] },
    games: { transform: [{ scale: at([0.6, 1.18, 1, 1], [0, 0.3, 0.45, 1]) }, { rotate: at(['0deg', '0deg', '8deg', '-6deg', '0deg'], [0, 0.5, 0.58, 0.7, 1]) }] },
  }[id];

  const icon = id === 'home' ? <HomeIcon color={tint} on={active} /> : id === 'courses' ? <CoursesIcon color={tint} on={active} /> : id === 'reels' ? <ReelsIcon color={tint} on={active} /> : <GamesIcon color={tint} on={active} />;
  const layer = { position: 'absolute' as const, left: 0, top: 0 };

  return (
    <Pressable
      onPress={() => {
        play(id === 'games' ? 800 : 600);
        Haptics.selectionAsync().catch(() => {});
        // The arrow lands about 40% into the animation; a firmer tap there makes it feel like a hit.
        if (id === 'games' && !reduced) setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), 320);
        onPress();
      }}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      style={{ flex: 1, alignItems: 'center', paddingTop: 7, gap: 2 }}
    >
      <View style={{ width: PILL_W, height: PILL_H, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ position: 'absolute', width: PILL_W, height: PILL_H, borderRadius: PILL_H / 2, backgroundColor: pill, opacity: on, transform: [{ scaleX: on.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }} />
        <Animated.View style={[{ width: ICON_W, height: ICON_H }, motion]}>
          {icon}
          {id === 'reels' ? (
            <Animated.View style={[layer, { opacity: on, transform: [{ scale: at([0, 0, 1.4, 1], [0, 0.45, 0.75, 1]) }] }]}>
              <PlayMark color={tint} />
            </Animated.View>
          ) : null}
          {id === 'games' ? (
            <>
              <Animated.View style={[layer, { opacity: on.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }), transform: [{ translateX: at([-20, 0, 0], [0, 0.38, 1]) }] }]}>
                <ArrowMark color={tint} />
              </Animated.View>
              <Animated.View style={[layer, { opacity: at([0, 0, 0.9, 0, 0], [0, 0.34, 0.4, 0.9, 1]), transform: [{ scale: at([0.3, 0.3, 1.8, 1], [0, 0.34, 0.9, 1]) }] }]}>
                <RippleMark color={tint} />
              </Animated.View>
            </>
          ) : null}
        </Animated.View>
      </View>
      <Txt variant="caption" color={tint} style={{ fontSize: 11, lineHeight: 15, fontFamily: active ? font.display : font.bold }}>{label}</Txt>
    </Pressable>
  );
}

function PractiseButton({ label, tint, onPress }: { label: string; tint: string; onPress: () => void }) {
  const reduced = useReducedMotion();
  const { pop, play } = usePop(reduced);
  const at = (output: (string | number)[]) => pop.interpolate({ inputRange: [0, 0.5, 1], outputRange: output as number[] });
  return (
    <Pressable
      onPress={() => {
        play(500);
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ flex: 1, alignItems: 'center', paddingTop: 7, gap: 2 }}
    >
      <Animated.View style={{ width: 52, height: PILL_H, borderRadius: 10, backgroundColor: brand.route, alignItems: 'center', justifyContent: 'center', transform: [{ scale: at([0.6, 1.3, 1]) }, { rotate: at(['-12deg', '6deg', '0deg']) }] }}>
        <Feather name="zap" size={20} color="#FFFFFF" />
      </Animated.View>
      <Txt variant="caption" color={tint} style={{ fontSize: 11, lineHeight: 15, fontFamily: font.bold }}>Practise</Txt>
    </Pressable>
  );
}

export function TabBar({ state }: BarProps) {
  const { colors } = useApp();
  const { exercises, flag } = useContent();
  const { wide } = useLayout();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  // Games takes the place the Me tab had. Staff can hide it with the `games` flag in the CMS.
  const gamesOn = flag('games', true);
  const practice = exercises.find((e) => e.status !== 'Done') ?? exercises[0];
  const current = state.routes[state.index]?.name;
  // Reels is a full-screen video feed, so the bar turns black there, like the feed it sits under.
  const onReels = current === 'reels';
  const c = onReels ? { ...dark, navBg: '#000000', lineSoft: '#000000', primaryText: '#FFFFFF', muted: 'rgba(255,255,255,0.7)', text: '#FFFFFF', sel: '#262A2E' } : colors;

  const slots: Slot[] = [
    { key: 'home', label: 'Home' },
    { key: 'courses', label: 'Courses' },
    { key: 'practise', label: 'Practise' },
    { key: 'reels', label: 'Reels' },
    ...(gamesOn ? [{ key: 'games', label: 'Games' } as Slot] : []),
  ];
  const index = Math.max(0, slots.findIndex((s) => s.key === current));
  const [width, setWidth] = useState(0);
  const slot = width / slots.length;
  const marker = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (!slot) return;
    Animated.timing(marker, { toValue: index * slot + (slot - MARKER_W) / 2, duration: reduced ? 0 : 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [index, slot, marker, reduced]);

  // The sidebar replaces this bar on wide windows.
  if (wide) return null;

  const bottom = Math.max(insets.bottom, 10);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', backgroundColor: c.navBg, borderTopWidth: 1, borderTopColor: c.lineSoft, paddingBottom: bottom, height: 62 + bottom }}>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -1, left: 0, width: MARKER_W, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: onReels ? '#FFFFFF' : brand.primary, transform: [{ translateX: marker }] }} />
      {slots.map((s) =>
        s.key === 'practise' ? (
          <PractiseButton key={s.key} tint={c.text} label={practice ? `Practise: ${practice.title}` : 'Practise'} onPress={() => (practice ? router.push(`/exercise/${practice.id}`) : router.navigate('/courses'))} />
        ) : (
          <Tab key={s.key} id={s.key} label={s.label} active={current === s.key} tint={current === s.key ? c.primaryText : c.muted} pill={c.sel} onPress={() => router.navigate(`/${s.key}`)} />
        ),
      )}
    </View>
  );
}
