import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Txt, useReducedMotion } from '@/components/ui';
import { RANK_BADGES } from '@/data/content';
import { router } from '@/lib/router';
import { onCelebrate } from '@/store/celebrate';
import { font } from '@/theme/tokens';

/** What each badge means, in words a student says ("You reached the top 10"). */
const REACHED: Record<string, string> = {
  top20: 'the top 20',
  top10: 'the top 10',
  top5: 'the top 5',
  podium: 'the podium',
  champion: 'the summit: #1 across all games',
};
const COLORS = ['#FFB020', '#0A6B4B', '#C8322A', '#5B3CC4', '#2E86DE', '#FFFFFF', '#F06292', '#3FD18B'];
const PIECES = 84;
const RAYS = 12;
const RINGS = 3;
const CONFETTI_MS = 2800;
const SAMPLES = 14;

type Piece = { x: Animated.AnimatedInterpolation<number>; y: Animated.AnimatedInterpolation<number>; r: Animated.AnimatedInterpolation<string>; o: Animated.AnimatedInterpolation<number>; w: number; h: number; color: string; round: boolean };

/** A small seeded random generator, so each celebration (each `seed`) gets its own burst. */
function seeded(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One burst of confetti from the medal: each piece flies out, slows in the air and falls, spinning. */
function makePieces(p: Animated.Value, seed: number): Piece[] {
  const random = seeded(seed);
  const input = Array.from({ length: SAMPLES + 1 }, (_, k) => k / SAMPLES);
  return Array.from({ length: PIECES }, (_, i) => {
    // Mostly upward and outward, like a blast, with a few low pieces for a full ring.
    const angle = -Math.PI / 2 + (random() - 0.5) * (i % 5 === 0 ? Math.PI * 2 : Math.PI * 1.35);
    const speed = 420 + random() * 560;
    const drag = 1.6 + random() * 1.2;
    const gravity = 820 + random() * 380;
    const spin = (random() < 0.5 ? -1 : 1) * (360 + random() * 900);
    const T = CONFETTI_MS / 1000;
    const at = (k: number) => {
      const t = k * T;
      const travel = (speed * (1 - Math.exp(-drag * t))) / drag;
      return { x: Math.cos(angle) * travel + Math.sin(t * 6 + i) * 10 * t, y: Math.sin(angle) * travel + 0.5 * gravity * t * t * 0.55 };
    };
    const pts = input.map(at);
    return {
      x: p.interpolate({ inputRange: input, outputRange: pts.map((q) => Math.round(q.x)) }),
      y: p.interpolate({ inputRange: input, outputRange: pts.map((q) => Math.round(q.y)) }),
      r: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${Math.round(spin * T)}deg`] }),
      o: p.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
      w: 6 + random() * 6,
      h: 9 + random() * 9,
      color: COLORS[i % COLORS.length],
      round: i % 4 === 0,
    };
  });
}

/**
 * The badge-earned celebration: a white flash, the screen shakes, shockwave rings burst out, light rays turn
 * behind the medal, the medal slams in with an overshoot and confetti explodes outward. A haptic timeline
 * matches it: three heavy thumps with the blast, a success buzz as the medal lands, then lighter taps as the
 * confetti settles. With Reduce Motion it is a calm fade with one success buzz.
 */
export function BadgeCelebration() {
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [badgeKey, setBadgeKey] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const flash = useState(() => new Animated.Value(0))[0];
  const shake = useState(() => new Animated.Value(0))[0];
  const medal = useState(() => new Animated.Value(0))[0];
  const words = useState(() => new Animated.Value(0))[0];
  const confetti = useState(() => new Animated.Value(0))[0];
  const spin = useState(() => new Animated.Value(0))[0];
  const rings = useState(() => Array.from({ length: RINGS }, () => new Animated.Value(0)))[0];
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pieces = useMemo(() => makePieces(confetti, run), [confetti, run]); // a fresh burst every time
  const badge = RANK_BADGES.find((b) => b.key === badgeKey);

  useEffect(() => onCelebrate((key) => {
    setBadgeKey(key);
    setRun((n) => n + 1);
  }), []);

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => {
    if (!badgeKey) return;
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
    const label = RANK_BADGES.find((b) => b.key === badgeKey)?.label ?? 'New';
    AccessibilityInfo.announceForAccessibility(`${label} badge earned`);
    [flash, shake, medal, words, confetti, spin, ...rings].forEach((v) => v.setValue(0));

    if (reduced) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      medal.setValue(1);
      Animated.timing(words, { toValue: 1, duration: 300, useNativeDriver: true }).start();
      return clearTimers;
    }

    const heavy = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    heavy();
    at(90, heavy);
    at(180, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid).catch(() => {}));
    at(430, () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}));
    at(700, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}));
    at(980, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}));
    at(1260, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}));

    Animated.sequence([
      Animated.timing(flash, { toValue: 1, duration: 90, useNativeDriver: true }),
      Animated.timing(flash, { toValue: 0, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
    Animated.sequence(
      [10, -9, 7, -5, 3, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 50, useNativeDriver: true })),
    ).start();
    Animated.stagger(
      130,
      rings.map((r) => Animated.timing(r, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true })),
    ).start();
    Animated.sequence([
      Animated.delay(120),
      Animated.spring(medal, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
    ]).start();
    Animated.timing(confetti, { toValue: 1, duration: CONFETTI_MS, easing: Easing.linear, useNativeDriver: true }).start();
    Animated.sequence([Animated.delay(450), Animated.timing(words, { toValue: 1, duration: 380, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true })]).start();
    const turn = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }));
    turn.start();
    return () => {
      turn.stop();
      clearTimers();
    };
  }, [badgeKey, run, reduced, flash, shake, medal, words, confetti, spin, rings]);

  const close = useCallback(() => setBadgeKey(null), []);
  const seeRank = useCallback(() => {
    setBadgeKey(null);
    router.push('/rank');
  }, []);

  if (!badge) return null;
  const size = Math.min(width, height);
  const medalScale = medal.interpolate({ inputRange: [0, 1], outputRange: [reduced ? 1 : 0.2, 1] });
  const medalTurn = medal.interpolate({ inputRange: [0, 1], outputRange: [reduced ? '0deg' : '-35deg', '0deg'] });
  const wordsY = words.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });
  const rayTurn = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
      <Animated.View style={[styles.fill, { backgroundColor: 'rgba(4, 18, 12, 0.86)', transform: [{ translateX: shake }] }]} accessibilityViewIsModal>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close the celebration" accessibilityRole="button" />
        <View pointerEvents="none" style={[styles.center, { top: height * 0.36 }]}>
          {!reduced ? (
            <Animated.View style={{ position: 'absolute', opacity: words.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }), transform: [{ rotate: rayTurn }] }}>
              {Array.from({ length: RAYS }, (_, i) => (
                <View key={i} style={{ position: 'absolute', left: -7, top: -size * 0.42, width: 14, height: size * 0.42, borderRadius: 7, backgroundColor: '#FFE7A8', opacity: 0.18, transform: [{ translateY: size * 0.21 }, { rotate: `${(360 / RAYS) * i}deg` }, { translateY: -size * 0.21 }] }} />
              ))}
            </Animated.View>
          ) : null}
          {!reduced
            ? rings.map((r, i) => (
                <Animated.View
                  key={i}
                  style={{ position: 'absolute', left: -80, top: -80, width: 160, height: 160, borderRadius: 80, borderWidth: 6 - i, borderColor: i === 1 ? '#FFFFFF' : badge.color, opacity: r.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.95, 0] }), transform: [{ scale: r.interpolate({ inputRange: [0, 1], outputRange: [0.3, 3.4 + i * 0.5] }) }] }}
                />
              ))
            : null}
          {!reduced
            ? pieces.map((q, i) => (
                <Animated.View key={i} style={{ position: 'absolute', left: -q.w / 2, top: -q.h / 2, width: q.w, height: q.round ? q.w : q.h, borderRadius: q.round ? q.w / 2 : 2, backgroundColor: q.color, opacity: q.o, transform: [{ translateX: q.x }, { translateY: q.y }, { rotate: q.r }] }} />
              ))
            : null}
          <Animated.View style={{ position: 'absolute', left: -74, top: -74, width: 148, height: 190, transform: [{ scale: medalScale }, { rotate: medalTurn }] }}>
            <View style={{ position: 'absolute', top: 112, left: 21, flexDirection: 'row', gap: 46 }}>
              <View style={{ width: 30, height: 64, backgroundColor: badge.color, borderBottomLeftRadius: 4, transform: [{ rotate: '16deg' }] }} />
              <View style={{ width: 30, height: 64, backgroundColor: badge.color, borderBottomRightRadius: 4, transform: [{ rotate: '-16deg' }] }} />
            </View>
            <View style={{ width: 148, height: 148, borderRadius: 74, backgroundColor: badge.color, borderWidth: 7, borderColor: '#FFE7A8', alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 112, height: 112, borderRadius: 56, borderWidth: 2, borderColor: 'rgba(255,255,255,0.65)', alignItems: 'center', justifyContent: 'center' }}>
                <Feather name={badge.icon} size={54} color="#FFFFFF" />
              </View>
            </View>
          </Animated.View>
        </View>
        <Animated.View style={[styles.words, { top: height * 0.36 + 130, opacity: words, transform: [{ translateY: wordsY }] }]}>
          <Txt variant="overline" color="#FFE7A8" style={{ textAlign: 'center', letterSpacing: 2 }}>Badge earned</Txt>
          <Txt variant="h1" color="#FFFFFF" style={{ textAlign: 'center', fontFamily: font.display, marginTop: 6 }} accessibilityRole="header">{badge.label}</Txt>
          <Txt variant="body" color="#D9EFE4" style={{ textAlign: 'center', marginTop: 8, maxWidth: 300 }}>
            You reached {REACHED[badge.key] ?? 'a new place'}. It’s yours to keep, even if your place changes.
          </Txt>
          <Pressable onPress={seeRank} accessibilityRole="button" style={({ pressed }) => [styles.primary, { backgroundColor: '#FFB020', opacity: pressed ? 0.85 : 1 }]}>
            <Txt variant="title" color="#2A1800" style={{ fontFamily: font.bold }}>See my rank</Txt>
          </Pressable>
          <Pressable onPress={close} accessibilityRole="button" style={({ pressed }) => [styles.secondary, { opacity: pressed ? 0.7 : 1 }]}>
            <Txt variant="title" color="#FFFFFF">Keep playing</Txt>
          </Pressable>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: flash }]} />
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { position: 'absolute', left: '50%', width: 0, height: 0, alignItems: 'center', justifyContent: 'center' },
  words: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  primary: { marginTop: 22, height: 52, minWidth: 220, paddingHorizontal: 28, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  secondary: { marginTop: 6, height: 48, minWidth: 220, alignItems: 'center', justifyContent: 'center' },
});
