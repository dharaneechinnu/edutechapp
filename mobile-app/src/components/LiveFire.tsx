import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useId, useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { fire } from '@/theme/tokens';

/*
 * The streak fire, drawn fresh every frame like fire in a film rather than one shape swaying on a loop:
 * - the base stays put; ripples are born low and travel up the flame, so the movement grows towards the tip
 * - three tongues (red edge, orange body, yellow-white core) each move on their own, so the flame splits and joins
 * - the tip stretches and drops in uneven flickers, and now and then a lick breaks off and fades as it rises
 * - a warm glow breathes behind it and small embers drift up and die out
 * The motion comes from smooth random noise, not sine waves, so it never repeats in a pattern the eye can catch.
 */

// ---------- smooth random noise (1D value noise, a few octaves) ----------
const hash = (i: number) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const vnoise = (x: number) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return (hash(i) * (1 - u) + hash(i + 1) * u) * 2 - 1;
};
/** About -1..1, smooth, never periodic. */
const fbm = (x: number) => 0.6 * vnoise(x) + 0.3 * vnoise(x * 2.07 + 5.3) + 0.1 * vnoise(x * 4.31 + 11.7);

// ---------- geometry ----------
type Pt = [number, number];
const r = (n: number) => Math.round(n * 100) / 100;

/** A closed, smooth outline through the points (Catmull-Rom as cubic curves). Lower `tension` keeps a point sharper. */
function smooth(pts: Pt[], tension: number[]) {
  const n = pts.length;
  let d = `M${r(pts[0][0])} ${r(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const k1 = tension[i] / 6;
    const k2 = tension[(i + 1) % n] / 6;
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) * k1, p1[1] + (p2[1] - p0[1]) * k1];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) * k2, p2[1] - (p3[1] - p1[1]) * k2];
    d += `C${r(c1[0])} ${r(c1[1])} ${r(c2[0])} ${r(c2[1])} ${r(p2[0])} ${r(p2[1])}`;
  }
  return `${d}Z`;
}

type Tongue = { cx: number; base: number; h: number; w: number; sway: number; speed: number; seed: number };
const LEVELS = 7;
/** How fast the fire moves (1 = the original speed). Lower is calmer. */
const PACE = 0.6;

/** One tongue of flame at time t (seconds). Returns its outline and where its tip is. */
function tongue(t: number, o: Tongue, lift: number) {
  // The tip flickers: a slow stretch plus quick uneven jumps.
  const h = o.h * lift * (1 + 0.14 * fbm(t * 2.1 + o.seed + 3) + 0.09 * fbm(t * 8.3 + o.seed + 9));
  // Ripples travel upward (u*k - t*speed), and grow with height so the base hardly moves.
  const centre = (u: number) => o.cx + o.sway * Math.pow(u, 1.5) * fbm(u * 2.4 - t * o.speed + o.seed);
  const half = (u: number) =>
    o.w * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.85) * (1 + 0.4 * u * fbm(u * 3.1 - t * o.speed * 1.3 + o.seed + 17));
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 1; i < LEVELS; i++) {
    const u = i / LEVELS;
    const y = o.base - h * u;
    const c = centre(u);
    const w = half(u);
    left.push([c - w, y]);
    right.unshift([c + w, y]);
  }
  const tip: Pt = [centre(1), o.base - h];
  const pts: Pt[] = [[o.cx, o.base + 0.7], ...left, tip, ...right];
  const tension = pts.map((p) => (p === tip ? 0.25 : 1));
  return { d: smooth(pts, tension), tip };
}

// The outer fire and the body are each a main tongue plus side tongues, filled alike, so they read as one fire whose
// top splits into tips that grow and shrink on their own.
const OUTER: Tongue = { cx: 12, base: 22.4, h: 17.5, w: 5.0, sway: 2.7, speed: 3.0, seed: 0 };
const OUTER_SIDES: Tongue[] = [
  { cx: 10.1, base: 22, h: 11.5, w: 3.0, sway: 2.4, speed: 3.3, seed: 17 },
  { cx: 13.9, base: 22, h: 12.5, w: 3.0, sway: 2.4, speed: 3.6, seed: 29 },
];
const BODY: Tongue = { cx: 12, base: 22.4, h: 13, w: 3.8, sway: 2.1, speed: 3.5, seed: 41 };
const BODY_SIDES: Tongue[] = [{ cx: 13.1, base: 22.2, h: 8.5, w: 2.3, sway: 1.8, speed: 3.8, seed: 57 }];
/** A side tongue's own flicker: it can shrink to half or stretch past its usual height. */
const sideLift = (t: number, o: Tongue, lift: number) => lift * (0.82 + 0.34 * fbm(t * 2.6 + o.seed + 101));
const CORE: Tongue = { cx: 12, base: 22.3, h: 7.2, w: 2.5, sway: 1.0, speed: 3.9, seed: 83 };

/** Frames at about 30 a second while the screen is in view; t in seconds, starting at a random point. */
function useFireTime(active: boolean) {
  const [t, setT] = useState(0);
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => {
    if (!active || !focused) return;
    const offset = Math.random() * 1000;
    let raf = 0;
    let last = 0;
    const step = (now: number) => {
      if (now - last >= 32) {
        last = now;
        setT(offset + now / 1000);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [active, focused]);
  return t;
}

/** The still flame, for Reduce Motion and the very first frame. */
const STILL = 'M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-6 1-9.5z';

/**
 * The live streak fire. Change `kick` (e.g. on tap) and it roars up for a moment, with a light tap of haptics.
 * Under Reduce Motion it is the still flame.
 */
export function LiveFlame({ size = 24, kick = 0, reduced = false }: { size?: number; kick?: number; reduced?: boolean }) {
  const t = useFireTime(!reduced);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  // When `kick` changes, note the time so the roar starts from this frame.
  const [seen, setSeen] = useState({ kick, at: -10 });
  if (seen.kick !== kick) setSeen({ kick, at: t });

  useEffect(() => {
    if (kick && Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, [kick]);

  if (reduced || t === 0) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Path d={STILL} fill={fire.body} />
      </Svg>
    );
  }

  // A tap makes it roar: taller fast, then settles over about 0.7 s.
  const since = t - seen.at;
  const roar = since >= 0 && since < 0.7 ? Math.sin((Math.PI * Math.min(since, 0.7)) / 0.7) * (since < 0.12 ? 1 : 1 - (since - 0.12) / 0.58) : 0;
  const lift = 1 + 0.35 * Math.max(0, roar);
  // The fire's own pace: slower than real seconds, so it burns calmly and the shape can be seen.
  const ft = t * PACE;

  const outer = tongue(ft, OUTER, lift);
  const outerSides = OUTER_SIDES.map((o) => tongue(ft, o, sideLift(ft, o, lift)).d);
  const body = tongue(ft, BODY, lift);
  const bodySides = BODY_SIDES.map((o) => tongue(ft, o, sideLift(ft, o, lift)).d);
  const core = tongue(ft, CORE, 1 + 0.2 * Math.max(0, roar));
  const glow = 0.5 + 0.15 * fbm(ft * 3.3 + 200) + 0.2 * Math.max(0, roar);

  // A lick that breaks off the tip now and then and fades as it rises.
  const LICK = 0.75;
  const k = Math.floor(ft / LICK);
  const p = ft / LICK - k;
  const lickOn = hash(k) > 0.4 && p < 0.45;
  const lick = lickOn
    ? tongue(ft, { cx: outer.tip[0] + (hash(k + 7) - 0.5) * 1.6, base: outer.tip[1] + 2.2 - p * 7, h: 3.4 * (1 - p * 1.4), w: 1.2 * (1 - p * 1.6), sway: 0.6, speed: 3, seed: k * 3.1 }, 1)
    : null;

  // Three embers, each rising from the flame and dying out on its own clock.
  const embers = [0, 1, 2].map((i) => {
    const period = 1.6 + i * 0.37;
    const n = Math.floor(ft / period + i * 0.31);
    const q = ft / period + i * 0.31 - n;
    const x = 12 + (hash(n * 13 + i) - 0.5) * 6 + fbm(ft * 1.7 + i * 9) * 1.2 * q;
    const y = 12 - q * 12;
    return { x, y, o: hash(n * 5 + i) > 0.3 ? Math.max(0, 1 - q * 1.3) : 0, r: 0.4 + 0.3 * hash(n + i * 3) };
  });

  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 24 24" style={{ overflow: 'visible' }}>
        <Defs>
          <RadialGradient id={`${id}g`} cx="50%" cy="65%" r="50%">
            <Stop offset="0" stopColor={fire.body} stopOpacity={glow} />
            <Stop offset="1" stopColor={fire.edge} stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id={`${id}o`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={fire.edge} stopOpacity={0.85} />
            <Stop offset="0.55" stopColor={fire.edge} />
            <Stop offset="1" stopColor={fire.body} />
          </LinearGradient>
          <LinearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={fire.body} />
            <Stop offset="1" stopColor={fire.core} />
          </LinearGradient>
          <LinearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={fire.core} />
            <Stop offset="1" stopColor={fire.spark} />
          </LinearGradient>
        </Defs>
        <Circle cx={12} cy={15} r={11} fill={`url(#${id}g)`} />
        {embers.map((e, i) => (e.o > 0 ? <Circle key={i} cx={r(e.x)} cy={r(e.y)} r={e.r} fill={fire.core} opacity={r(e.o)} /> : null))}
        {lick ? <Path d={lick.d} fill={fire.body} opacity={r(Math.pow(1 - p / 0.45, 1.5))} /> : null}
        {outerSides.map((d, i) => <Path key={`o${i}`} d={d} fill={`url(#${id}o)`} />)}
        <Path d={outer.d} fill={`url(#${id}o)`} />
        {bodySides.map((d, i) => <Path key={`b${i}`} d={d} fill={`url(#${id}b)`} />)}
        <Path d={body.d} fill={`url(#${id}b)`} />
        <Path d={core.d} fill={`url(#${id}c)`} opacity={r(0.85 + 0.15 * fbm(ft * 6 + 300))} />
      </Svg>
    </View>
  );
}
