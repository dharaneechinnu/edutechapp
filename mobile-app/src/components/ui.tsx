import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { usePressGuard } from '@/lib/pressGuard';
import { router } from '@/lib/router';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Pressable,
  type PressableProps,
  ScrollView,
  type ScrollViewProps,
  StyleSheet,
  Text,
  type TextProps,
  View,
  type ViewStyle,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { climbHeight, RANK_BADGES } from '@/data/content';
import { LiveFlame as LiveFire } from './LiveFire';
import { images } from '@/data/images';
import { useT } from '@/i18n/strings';
import { CONTENT_MAX, TABLET, TABLET_MAX, useLayout } from '@/layout/useLayout';
import { useApp, useColors } from '@/store/AppStore';
import { brand, figure, font, radius } from '@/theme/tokens';

export type IconName = React.ComponentProps<typeof Feather>['name'];

// ---------- text ----------
type Variant = 'display' | 'h1' | 'h2' | 'h3' | 'title' | 'body' | 'bodyStrong' | 'small' | 'caption' | 'overline' | 'mono';
// Line heights sit near 1.4-1.5 so Tamil vowel signs above and below the line never clip.
const variants: Record<Variant, TextStyle> = {
  display: { fontFamily: font.display, fontSize: 32, lineHeight: 47 },
  h1: { fontFamily: font.display, fontSize: 27, lineHeight: 40 },
  h2: { fontFamily: font.display, fontSize: 22, lineHeight: 32 },
  h3: { fontFamily: font.bold, fontSize: 19, lineHeight: 28 },
  title: { fontFamily: font.bold, fontSize: 16, lineHeight: 23 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: font.semibold, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 21 },
  caption: { fontFamily: font.medium, fontSize: 13, lineHeight: 19 },
  overline: { fontFamily: font.semibold, fontSize: 13, lineHeight: 19 },
  mono: { fontFamily: font.code, fontSize: 13, lineHeight: 18 },
};

/** True when the learner turned on Reduce Motion / Remove animations. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => live && setReduced(v)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

export function Txt({
  variant = 'body',
  color,
  muted,
  style,
  ...rest
}: TextProps & { variant?: Variant; color?: string; muted?: boolean }) {
  const c = useColors();
  return <Text {...rest} style={[variants[variant], { color: color ?? (muted ? c.muted : c.text) }, style]} />;
}

// ---------- pressable with a soft press-in scale ----------
const OUTER_KEYS = [
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'width', 'minWidth', 'maxWidth', 'alignSelf',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'position', 'top', 'left', 'right', 'bottom', 'zIndex',
] as const satisfies readonly (keyof ViewStyle)[];

/**
 * The app's pressable. Repeat taps are dropped while the last one is still being handled
 * (see usePressGuard); pass `guard={false}` for controls meant to be tapped quickly, such as
 * a keypad or a stepper.
 */
export function Tap({ style, children, scaleTo = 0.97, guard = true, onPress, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; scaleTo?: number; guard?: boolean; children?: React.ReactNode }) {
  const guarded = usePressGuard(guard ? onPress : null).onPress;
  const scale = useState(() => new Animated.Value(1))[0];
  const [hover, setHover] = useState(false);
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  // Sizing and placement belong on the outer Pressable (the flex child); visuals stay on the inner view.
  const flat: ViewStyle = (StyleSheet.flatten(style as StyleProp<ViewStyle>) as ViewStyle | undefined) ?? {};
  const outer: ViewStyle = {};
  const inner: ViewStyle = { ...flat };
  for (const k of OUTER_KEYS) {
    if (flat[k] !== undefined) {
      (outer as Record<string, unknown>)[k] = flat[k];
      delete (inner as Record<string, unknown>)[k];
    }
  }
  // Style objects are read-only in RN 0.88 types, so the fill rules go in their own object.
  const fill: ViewStyle = {
    ...(outer.width !== undefined ? { width: '100%' } : null),
    ...(outer.flex !== undefined || outer.flexGrow !== undefined ? { flexGrow: 1 } : null),
  };
  return (
    <Pressable {...rest} onPress={guard ? guarded : onPress} style={outer} onPressIn={(e) => { to(scaleTo); rest.onPressIn?.(e); }} onPressOut={(e) => { to(1); rest.onPressOut?.(e); }}>
      <Animated.View style={[inner, fill, { transform: [{ scale }] }, rest.disabled ? { opacity: 0.55 } : null]}>{children}</Animated.View>
    </Pressable>
  );
}

// ---------- layout ----------
export function Screen({
  children,
  scroll = true,
  padded = true,
  bottomSpace = 32,
  contentStyle,
  maxWidth,
  ...rest
}: ScrollViewProps & {
  scroll?: boolean;
  padded?: boolean;
  bottomSpace?: number;
  contentStyle?: StyleProp<ViewStyle>;
  /** Narrower column for list and form pages (settings, notifications…) on tablets and desktops. */
  maxWidth?: number;
  children?: React.ReactNode;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { wide, width, gutter } = useLayout();
  const tablet = !wide && width >= TABLET;
  const max = Math.min(maxWidth ?? CONTENT_MAX, tablet ? TABLET_MAX : CONTENT_MAX) + (padded ? gutter * 2 : 0);
  const pad: ViewStyle = wide
    ? // Desktop: a centred reading column; the sidebar handles navigation so there is no tab bar to clear.
      { paddingTop: 28, paddingHorizontal: padded ? gutter : 0, paddingBottom: 48, width: '100%', maxWidth: max, alignSelf: 'center' }
    : tablet
      ? // Tablets and phones in landscape: the mobile layout, centred instead of stretched.
        { paddingTop: insets.top + 16, paddingHorizontal: padded ? gutter : 0, paddingBottom: insets.bottom + bottomSpace, width: '100%', maxWidth: max, alignSelf: 'center' }
      : { paddingTop: insets.top + 8, paddingHorizontal: padded ? 20 : 0, paddingBottom: insets.bottom + bottomSpace };
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: c.bg }, pad, contentStyle]}>{children}</View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[pad, contentStyle]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" {...rest}>
      {children}
    </ScrollView>
  );
}

export function Row({ style, children, gap = 10 }: { style?: StyleProp<ViewStyle>; children?: React.ReactNode; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Card({ style, children }: { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const c = useColors();
  // Flat, like printed board stock: a 1px line, no shadow.
  return (
    <View style={[{ backgroundColor: c.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: c.lineSoft }, style]}>
      {children}
    </View>
  );
}

// ---------- buttons ----------
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  fill,
  style,
}: {
  label: string;
  /** May return a promise: the button then shows its spinner and ignores taps until it settles. */
  onPress?: () => unknown;
  variant?: 'primary' | 'outline' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  /** A brand colour for a primary button (e.g. an in-app message's theme). Text is white. */
  fill?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const { onPress: press, pending } = usePressGuard(onPress);
  const busy = loading || pending;
  const off = disabled || busy;
  const bg = variant === 'primary' ? (disabled ? c.lineSoft : brand.primary) : variant === 'danger' ? (disabled ? c.lineSoft : c.dangerFill) : 'transparent';
  const fg = variant === 'primary' || variant === 'danger' ? (disabled ? c.dim : '#FFFFFF') : variant === 'ghost' ? c.primaryText : c.text;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off }}
      onPress={off ? undefined : press}
      guard={false}
      style={[
        { minHeight: 52, paddingVertical: 12, borderRadius: radius.md, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 18 },
        variant === 'outline' && { borderWidth: 1.5, borderColor: c.line },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Feather name={icon} size={18} color={fg} /> : null}
      <Txt variant="title" color={fg} style={{ fontSize: 16 }}>{label}</Txt>
    </Tap>
  );
}

export function IconButton({ icon, onPress, label, size = 44, badge, color, bg }: { icon: IconName; onPress?: () => void; label: string; size?: number; badge?: number; color?: string; bg?: string }) {
  const c = useColors();
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: bg ?? c.surface, borderWidth: bg ? 0 : 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}
    >
      <Feather name={icon} size={18} color={color ?? c.text} />
      {badge ? (
        <View style={[styles.badge, { borderColor: c.bg }]}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </Tap>
  );
}

export function BackHeader({ title, right, onBack }: { title?: string; right?: React.ReactNode; onBack?: () => void }) {
  return (
    <Row style={{ marginBottom: 8 }} gap={12}>
      <IconButton icon="chevron-left" label="Back" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} />
      {title ? <Txt variant="h2" style={{ flex: 1 }} numberOfLines={1}>{title}</Txt> : <View style={{ flex: 1 }} />}
      {right}
    </Row>
  );
}

export function SectionHeader({ title, action, onAction, style, index }: { title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle>; index?: string }) {
  const c = useColors();
  // Section head: the title and an optional action. `index` is kept for callers whose order carries meaning.
  return (
    <View style={[{ marginTop: 32, marginBottom: 12 }, style]}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Row gap={8} style={{ alignItems: 'baseline', flexShrink: 1 }}>
          {index ? <Txt variant="overline" muted>{index}</Txt> : null}
          <Txt variant="h2" accessibilityRole="header">{title}</Txt>
        </Row>
        {action ? (
          <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button" accessibilityLabel={action} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Txt variant="title" color={c.primaryText} style={{ fontSize: 14 }}>{action}</Txt>
            <Feather name="chevron-right" size={16} color={c.primaryText} />
          </Pressable>
        ) : null}
      </Row>
    </View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  const c = useColors();
  return (
    <Tap
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={{
        minHeight: 44,
        paddingHorizontal: 15,
        borderRadius: 22,
        borderWidth: 1.5,
        borderColor: selected ? c.text : c.line,
        backgroundColor: selected ? c.text : 'transparent',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      }}
    >
      {icon ? <Feather name={icon} size={15} color={selected ? c.bg : c.text} /> : null}
      <Txt variant="caption" color={selected ? c.bg : c.text} style={{ fontSize: 14, fontFamily: font.semibold }}>{label}</Txt>
    </Tap>
  );
}

export function ChipRow({ options, value, onChange }: { options: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }} style={{ marginHorizontal: -20 }}>
      {options.map((o) => <Chip key={o} label={o} selected={value === o} onPress={() => onChange(o)} />)}
    </ScrollView>
  );
}

export function ProgressBar({ value, height = 4, color = brand.primary, track }: { value: number; height?: number; color?: string; track?: string }) {
  const c = useColors();
  const anim = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(anim, { toValue: Math.max(0, Math.min(1, value)), duration: 600, useNativeDriver: false }).start();
  }, [value, anim]);
  return (
    <View style={{ height, borderRadius: 1, backgroundColor: track ?? c.lineSoft, overflow: 'hidden' }}>
      <Animated.View style={{ height, borderRadius: 1, backgroundColor: color, width: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

export function Pill({ label, bg, fg, icon }: { label: string; bg: string; fg: string; icon?: IconName }) {
  return (
    <View style={{ alignSelf: 'flex-start', minHeight: 26, paddingVertical: 2, paddingHorizontal: 10, borderRadius: 13, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      {icon ? <Feather name={icon} size={12} color={fg} /> : null}
      <Txt variant="caption" color={fg} style={{ fontFamily: font.bold, fontSize: 12.5, lineHeight: 18 }}>{label}</Txt>
    </View>
  );
}

export function FadeIn({ delay = 0, children, style }: { delay?: number; children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useState(() => new Animated.Value(0))[0];
  const reduced = useReducedMotion();
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: reduced ? 160 : 320, delay: reduced ? 0 : delay, easing: Easing.out(Easing.exp), useNativeDriver: true }).start();
  }, [v, delay, reduced]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [reduced ? 0 : 10, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

// ---------- brand mark ----------
/** The mark: a lowercase "c" drawn as an open bracket, with a vermilion text cursor. */
export function LogoMark({ size = 40, tile = true, inverted = false }: { size?: number; tile?: boolean; inverted?: boolean }) {
  const stroke = tile ? (inverted ? brand.ink : brand.paper) : brand.ink;
  const mark = (
    <Svg width={tile ? size * 0.58 : size} height={tile ? size * 0.58 : size} viewBox="0 0 24 24">
      <Path d="M17.2 7.4A6.6 6.6 0 1 0 17.2 16.6" fill="none" stroke={stroke} strokeWidth={3.2} strokeLinecap="round" />
      <Circle cx={17.7} cy={12} r={1.9} fill={brand.led} />
    </Svg>
  );
  if (!tile) return mark;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.18, backgroundColor: inverted ? brand.paper : brand.ink, alignItems: 'center', justifyContent: 'center' }}>
      {mark}
    </View>
  );
}

// ---------- bottom sheet ----------
export function Sheet({ visible, onClose, children, label }: { visible: boolean; onClose: () => void; children?: React.ReactNode; label: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  // Phones get a bottom sheet; wide windows a centred dialog, where a sheet would span the whole screen.
  return (
    <Modal visible={visible} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: wide ? 'center' : 'stretch', padding: wide ? 24 : 0 }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} onPress={onClose} accessibilityLabel="Close" />
        <View
          accessibilityViewIsModal
          accessibilityLabel={label}
          style={
            wide
              ? { backgroundColor: c.surface, borderRadius: 16, padding: 24, gap: 14, width: '100%', maxWidth: 520, maxHeight: '85%' }
              : { backgroundColor: c.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, paddingTop: 12, paddingBottom: insets.bottom + 24, gap: 14 }
          }
        >
          {wide ? null : <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.line }} />}
          {children}
        </View>
      </View>
    </Modal>
  );
}

// ---------- toast (rendered once in the root layout) ----------
export function Toast() {
  const { toastMsg, toastTone, colors: c } = useApp();
  const tone = { success: { icon: 'check' as IconName, bg: brand.route }, info: { icon: 'info' as IconName, bg: brand.purple }, blocked: { icon: 'lock' as IconName, bg: brand.orange } }[toastTone];
  const insets = useSafeAreaInsets();
  const v = useState(() => new Animated.Value(0))[0];
  const { wide } = useLayout();
  useEffect(() => {
    Animated.timing(v, { toValue: toastMsg ? 1 : 0, duration: 220, useNativeDriver: true }).start();
  }, [toastMsg, v]);
  if (!toastMsg) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: 20,
        right: 20,
        bottom: wide ? 32 : insets.bottom + 100,
        ...(wide ? { alignSelf: 'center', left: undefined, right: undefined, maxWidth: 440, minWidth: 320 } : null),
        opacity: v,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }],
        backgroundColor: c.text,
        borderRadius: 16,
        paddingHorizontal: 16,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: tone.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={tone.icon} size={13} color="#FFFFFF" />
      </View>
      <Txt variant="bodyStrong" color={c.bg} style={{ flex: 1, fontSize: 14 }}>{toastMsg}</Txt>
    </Animated.View>
  );
}

// ---------- route board ----------
/** Translucent dark wash for controls sitting on the green top bar. */
export const onBarBg = 'rgba(0,0,0,0.22)';

/**
 * The green top bar shared by the tab screens: a title on the left, controls on the right.
 * It sits under the status bar, so the status bar icons go light while the screen is in front.
 */
/**
 * The route-green app bar. Pass `logo` to show the brand mark instead of a text title.
 * The learner's avatar sits at the right end and opens profile and settings; on wide screens the sidebar has it instead.
 */
/** The fixed rope up the slope: from near the foot to the summit anchor. */
const ROPE = { from: { x: 6.5, y: 31.5 }, to: { x: 20.5, y: 17.2 } };
// The slope runs from the lower left to the peak at (21, 17). His feet start at `start` and end `climb` further on,
// still on the slope. He is drawn 0.44 size so his head stays inside the pill even at the summit.
const MOUNTAIN = { w: 46, h: 40, start: { x: 5, y: 34.5 }, climb: { x: 13.5, y: 14.8 }, man: { w: 12, h: 15, scale: 0.44 } };
/** Set once the opening climb has played, so switching tabs doesn't make him start over each time. */
let climbShown = false;

/**
 * "Where I stand": the student's place by total score across all games, shown as the adult man on a mountain. The
 * better the place, the higher he is on the slope, and rank #1 puts him at the summit under a flag. The first time
 * the bar appears in a session he walks up from the foot of the mountain to his place. When the place improves he
 * climbs on to the new spot at a brisk pace and the number pops; a place that drops just moves him back down, with
 * nothing sad about it. Where he stops he keeps a slow hiking step. Under Reduce Motion he stands still and moves
 * without animation. Tapping opens My rank, with the badges.
 */
function RankChip({ rank, players }: { rank: number; players: number }) {
  const { state } = useApp();
  const reduced = useReducedMotion();
  // 0 at the foot of the mountain, 1 at the summit; rank 1 is the summit (data/content.ts).
  const height = climbHeight(rank, players);
  const earned = state.gameRank?.badges ?? [];
  const [seen, setSeen] = useState(rank);
  // Counts up on every improvement, so the brisk pace restarts if the place improves again while he climbs.
  const [burst, setBurst] = useState(0);
  const pop = useState(() => new Animated.Value(1))[0];
  // The first time: he starts at the foot and walks up. After that he is already where he belongs.
  const [arriving, setArriving] = useState(!climbShown && !reduced);
  const climb = useState(() => new Animated.Value(climbShown ? height : 0))[0];
  // Derived during render, the way React wants it: a better place is a lower number.
  if (seen !== rank) {
    setSeen(rank);
    if (rank < seen) setBurst((b) => b + 1);
  }
  useEffect(() => {
    if (reduced) {
      climb.setValue(height);
      return;
    }
    climbShown = true;
    const move = Animated.timing(climb, { toValue: height, duration: 2600, easing: Easing.inOut(Easing.cubic), useNativeDriver: true });
    move.start(() => setArriving(false));
    return () => move.stop();
  }, [height, reduced, climb]);
  useEffect(() => {
    if (!burst) return;
    const done = setTimeout(() => setBurst(0), 1700);
    if (!reduced) {
      Animated.sequence([
        Animated.timing(pop, { toValue: 1.35, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }),
      ]).start();
    }
    return () => clearTimeout(done);
  }, [burst, reduced, pop]);
  const x = climb.interpolate({ inputRange: [0, 1], outputRange: [0, MOUNTAIN.climb.x] });
  const y = climb.interpolate({ inputRange: [0, 1], outputRange: [0, -MOUNTAIN.climb.y] });

  return (
    <Pressable
      onPress={() => router.push('/rank')}
      accessibilityRole="button"
      accessibilityLabel={`Game rank ${rank} of ${players} players. Opens your rank and badges`}
      hitSlop={4}
      style={({ pressed }) => ({ height: 40, paddingLeft: 6, paddingRight: 12, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.16)', opacity: pressed ? 0.8 : 1 })}
    >
      <View style={{ width: MOUNTAIN.w, height: MOUNTAIN.h }}>
        <Svg width={MOUNTAIN.w} height={MOUNTAIN.h} viewBox="0 0 46 40">
          <Path d="M0 40 L21 17 L27 25 L32 20 L46 40 Z" fill="rgba(0,0,0,0.3)" />
          <Path d="M21 17 L24.2 21.4 L21 20.4 L18.4 21.6 Z" fill="#FFFFFF" />
          {/* The fixed rope up the slope, anchored at the summit, with a peg at each badge: filled once earned. */}
          <Line x1={ROPE.from.x} y1={ROPE.from.y} x2={ROPE.to.x} y2={ROPE.to.y} stroke="rgba(255,255,255,0.9)" strokeWidth={1} strokeDasharray="2 1.4" />
          {RANK_BADGES.map((b) => {
            const h = climbHeight(b.at, Math.max(players, 21));
            return <Circle key={b.key} cx={ROPE.from.x + h * (ROPE.to.x - ROPE.from.x)} cy={ROPE.from.y + h * (ROPE.to.y - ROPE.from.y)} r={1.7} fill={earned.includes(b.key) ? brand.orange : 'none'} stroke="#FFFFFF" strokeWidth={0.8} />;
          })}
          {rank === 1 ? <Path d="M21 17 L21 8.5 L28 11 L21 13.6" fill="none" stroke={brand.orange} strokeWidth={1.6} strokeLinejoin="round" /> : null}
        </Svg>
        {/* His feet stand on the slope: the foot of the climb is the lower left, the summit the peak. */}
        <Animated.View style={{ position: 'absolute', left: MOUNTAIN.start.x - MOUNTAIN.man.w / 2, top: MOUNTAIN.start.y - MOUNTAIN.man.h, transform: [{ translateX: x }, { translateY: y }] }}>
          <View style={{ width: MOUNTAIN.man.w, height: MOUNTAIN.man.h }}>
            <View style={{ width: 28, height: 34, transform: [{ scale: MOUNTAIN.man.scale }], transformOrigin: 'top left' }}>
              <Runner pace={burst > 0 ? 'fast' : arriving ? 'normal' : 'easy'} />
            </View>
          </View>
        </Animated.View>
      </View>
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <Txt variant="title" color="#FFFFFF" style={{ fontFamily: font.display }}>#{rank}</Txt>
      </Animated.View>
    </Pressable>
  );
}

/** `rank`: show the student's game rank chip (the Games tab only; Home keeps the streak instead). */
export function TopBar({ title, logo = false, profile = true, rank = false, children }: { title?: string; logo?: boolean; profile?: boolean; rank?: boolean; children?: React.ReactNode }) {
  const { isDark, state } = useApp();
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle(isDark ? 'light' : 'dark');
    }, [isDark]),
  );
  return (
    <View style={{ backgroundColor: brand.route, paddingTop: insets.top + 8, paddingBottom: 12, paddingHorizontal: 20 }}>
      <Row gap={8}>
        {logo ? (
          <View style={{ flex: 1, alignItems: 'flex-start' }} accessibilityRole="header" accessibilityLabel="Curiomate">
            <LogoMark size={40} inverted />
          </View>
        ) : (
          <Txt variant="h3" color="#FFFFFF" style={{ flex: 1, fontFamily: font.display }} accessibilityRole="header" numberOfLines={1}>{title}</Txt>
        )}
        {children}
        {rank && state.gameRank ? <RankChip rank={state.gameRank.rank} players={state.gameRank.players} /> : null}
        {profile && !wide ? (
          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel={`${state.name || 'Your'} profile and settings`}
            hitSlop={4}
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
          >
            <Image source={images.avatarUser} style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)' }} />
          </Pressable>
        ) : null}
      </Row>
    </View>
  );
}

/**
 * A course's length as a row of stops: one step per lesson, solid when passed, ringed when current,
 * hollow when ahead. Long routes are grouped so a step never gets thinner than a few points.
 */
export function StepBar({ total, done, current }: { total: number; done: number; current?: number }) {
  const c = useColors();
  const steps = Math.min(Math.max(total, 1), 24);
  const per = Math.max(total, 1) / steps;
  return (
    <View style={{ flexDirection: 'row', gap: 3, height: 8 }} accessible accessibilityLabel={`${done} of ${total} stops passed`}>
      {Array.from({ length: steps }, (_, i) => {
        const upTo = (i + 1) * per;
        const passed = upTo <= done + 0.001;
        const here = !passed && current !== undefined && current <= upTo && current > i * per;
        return (
          <View
            key={i}
            style={{
              flex: 1,
              borderRadius: 2,
              backgroundColor: passed ? brand.route : 'transparent',
              borderWidth: passed ? 0 : here ? 2 : 1.5,
              borderColor: here ? c.text : c.stopUp,
            }}
          />
        );
      })}
    </View>
  );
}
/** The streak's own mark (practise keeps the zap). */
export function Flame({ size = 16, color = brand.led }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-6 1-9.5z" fill={color} />
    </Svg>
  );
}

/**
 * A clock that runs 0 → 1 at a steady speed, forever. Looks are made from it with `wave`, so motion never eases to a
 * stop between steps. (The loop is two steps, run then jump back to 0, because a one-step loop stops after one round
 * on web. Every wave has the same value at 0 and 1, so the jump can't be seen.) Stands at 0 under Reduce Motion.
 */
function useLoopClock(period: number, reduced: boolean) {
  const clock = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    clock.setValue(0);
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(clock, { toValue: 1, duration: period, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(clock, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [clock, period, reduced]);
  return clock;
}

/** Samples a periodic function f(t), t in 0..1, finely enough that the line between samples reads as a curve. */
function wave(clock: Animated.Value, f: (t: number) => number, unit = '') {
  const n = 48;
  const inputRange = Array.from({ length: n + 1 }, (_, i) => i / n);
  const values = inputRange.map((t) => Math.round(f(t) * 1000) / 1000);
  return unit
    ? clock.interpolate({ inputRange, outputRange: values.map((v) => `${v}${unit}`) })
    : clock.interpolate({ inputRange, outputRange: values });
}
const TAU = Math.PI * 2;

/** The live streak fire (components/LiveFire.tsx); still under Reduce Motion. */
export function LiveFlame({ size = 24, kick = 0 }: { size?: number; kick?: number }) {
  return <LiveFire size={size} kick={kick} reduced={useReducedMotion()} />;
}

/**
 * The LED destination board: route number in dot-matrix amber, a "next stop" label in the app language over the lesson title.
 * When the destination changes the lettering blinks twice, like an LED panel refreshing (skipped under Reduce Motion).
 */
export function LedBoard({ code, title, meta, label, style }: { code: string; title: string; meta?: string; /** Replaces "Next stop", e.g. "Tomorrow starts here". */ label?: string; style?: StyleProp<ViewStyle> }) {
  // The board speaks the app's language only; an untranslated language falls back to English.
  const t = useT();
  const nextStop = label ?? t.nextStop;
  const reduced = useReducedMotion();
  const blink = useState(() => new Animated.Value(1))[0];
  const first = React.useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduced) return;
    const step = (v: number) => Animated.timing(blink, { toValue: v, duration: 90, easing: Easing.step0, useNativeDriver: true });
    Animated.sequence([step(0.15), step(1), step(0.15), step(1)]).start();
  }, [title, blink, reduced]);
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${nextStop}: ${title}${meta ? `. ${meta}` : ''}`}
      style={[{ backgroundColor: brand.board, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 16, gap: 8, borderTopWidth: 1, borderTopColor: brand.boardLine, borderBottomWidth: 1, borderBottomColor: brand.boardLine }, style]}
    >
      <Animated.View style={{ gap: 6, opacity: blink }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ minWidth: 88, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 2, borderColor: brand.boardLine, alignItems: 'center' }}>
            <Text style={{ fontFamily: font.led, fontSize: 30, lineHeight: 40, color: brand.led }} numberOfLines={1}>{code}</Text>
          </View>
          <Text style={{ flex: 1, fontFamily: font.bold, fontSize: 16, lineHeight: 25, color: brand.ledDim }} numberOfLines={2}>{nextStop}</Text>
        </View>
        <Text style={{ fontFamily: font.display, fontSize: 22, lineHeight: 32, color: brand.led }} numberOfLines={2}>{title}</Text>
      </Animated.View>
      {meta ? <Text style={{ fontFamily: font.medium, fontSize: 13, lineHeight: 19, color: '#A8B0B7' }}>{meta}</Text> : null}
    </View>
  );
}

export type RouteStopData = { key: string; title: string; meta: string; state: 'done' | 'now' | 'up' | 'locked'; onPress?: () => void };

// Lanes, left to right: the runner, the route line with its stop marks, then the text.
const BUS_LANE = 32;
const LINE_X = BUS_LANE + 11;
const MARK_TOP = 14;

function StopLine({ dashed, color, edge }: { dashed: boolean; color: string; edge: 'in' | 'out' }) {
  const place: ViewStyle = edge === 'in' ? { top: 0, height: MARK_TOP + 2 } : { top: MARK_TOP + 20, bottom: 0 };
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', left: LINE_X - 2, width: 4 }, place]}>
      <Svg width={4} height="100%">
        <Line x1={2} y1={0} x2={2} y2="100%" stroke={color} strokeWidth={4} strokeDasharray={dashed ? '6 6' : undefined} />
      </Svg>
    </View>
  );
}

function StopMark({ state, c }: { state: RouteStopData['state']; c: ReturnType<typeof useColors> }) {
  const base = { position: 'absolute' as const, left: LINE_X - 11, top: MARK_TOP, width: 22, height: 22, borderRadius: 11, alignItems: 'center' as const, justifyContent: 'center' as const };
  if (state === 'done') return <View style={[base, { backgroundColor: brand.route }]}><Feather name="check" size={12} color="#FFFFFF" /></View>;
  if (state === 'now') return <View style={[base, { backgroundColor: c.bg, borderWidth: 4, borderColor: c.text }]} />;
  return <View style={[base, { backgroundColor: c.bg, borderWidth: 3, borderColor: c.stopUp }]}>{state === 'locked' ? <Feather name="lock" size={9} color={c.muted} /> : null}</View>;
}

/**
 * The learner on the route: a runner at the current stop. Legs bend at the knee and swing from the hip, arms pump
 * the other way, and the body bobs on each stride. Faces along the route. Under Reduce Motion it holds one pose.
 */
export type Pace = 'easy' | 'normal' | 'fast';
const PACE: Record<Pace, { period: number; reach: number }> = {
  easy: { period: 960, reach: 0.8 }, // a relaxed jog
  normal: { period: 640, reach: 1 },
  fast: { period: 380, reach: 1.25 }, // a sprint: quicker strides, bigger swings
};

export function Runner({ pace = 'normal' }: { pace?: Pace }) {
  const reduced = useReducedMotion();
  // One stride every 640 ms by default. Limbs swing like pendulums (a sine wave), so they slow at each end of the
  // swing and never stop dead.
  const clock = useLoopClock(PACE[pace].period, reduced);
  const reach = PACE[pace].reach;
  const swing = (amp: number, phase = 0, mid = 0) => wave(clock, (t) => mid + reach * amp * Math.sin(TAU * t + phase), 'deg');
  // Two bobs per stride: up as each foot pushes off.
  const bob = wave(clock, (t) => -1.6 * Math.abs(Math.sin(TAU * t)));
  // The knee bends most while the thigh swings forward (its angle falling, i.e. cos < 0) and straightens as the foot
  // pushes back on the ground. Bending it on the back swing instead makes the runner look like it runs backwards.
  const knee = (phase: number) => wave(clock, (t) => 38 - 30 * Math.cos(TAU * t + phase), 'deg');

  // Negative rotation swings a hanging limb forward (to the right, the way the runner faces).
  const leg = (thigh: Animated.AnimatedInterpolation<string>, knee: Animated.AnimatedInterpolation<string>, shade: number) => (
    <Animated.View style={{ position: 'absolute', left: 11, top: 18, width: 4.5, height: 8, borderRadius: 2.2, backgroundColor: figure.skin, opacity: shade, transformOrigin: 'top', transform: [{ rotate: thigh }] }}>
      <Animated.View style={{ position: 'absolute', left: 0.5, top: 6.5, width: 3.6, height: 8, borderRadius: 1.8, backgroundColor: figure.skin, transformOrigin: 'top', transform: [{ rotate: knee }] }}>
        <View style={{ position: 'absolute', left: -0.5, top: 6.5, width: 6.5, height: 3, borderRadius: 1.5, backgroundColor: figure.shoe, borderBottomWidth: 1, borderBottomColor: figure.sole }} />
      </Animated.View>
    </Animated.View>
  );
  const arm = (shoulder: Animated.AnimatedInterpolation<string>, shade: number) => (
    <Animated.View style={{ position: 'absolute', left: 12, top: 9, width: 3.4, height: 6, borderRadius: 1.7, backgroundColor: figure.shirt, opacity: shade, transformOrigin: 'top', transform: [{ rotate: shoulder }] }}>
      <View style={{ position: 'absolute', left: 0.3, top: 4.6, width: 2.8, height: 5.5, borderRadius: 1.4, backgroundColor: figure.skin, transformOrigin: 'top', transform: [{ rotate: '-80deg' }] }} />
    </Animated.View>
  );
  return (
    <Animated.View style={{ width: 28, height: 34, transform: [{ translateY: bob }] }}>
      {/* far side first (a shade darker), near side last */}
      {arm(swing(42, Math.PI), 0.75)}
      {leg(swing(38, 0, -8), knee(0), 0.8)}
      {/* shorts and shirt, leaning into the run */}
      <View style={{ position: 'absolute', left: 10, top: 15.5, width: 7.5, height: 5.5, borderRadius: 2, backgroundColor: figure.shorts, transform: [{ rotate: '8deg' }] }} />
      <View style={{ position: 'absolute', left: 10.5, top: 7.5, width: 7.5, height: 10.5, borderRadius: 3, backgroundColor: figure.shirt, transform: [{ rotate: '12deg' }] }} />
      {/* head: face, hair over the top and back, an ear */}
      <View style={{ position: 'absolute', left: 12, top: 0, width: 7, height: 8, borderRadius: 3.5, backgroundColor: figure.skin, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: -1, top: -1, width: 8, height: 4, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: figure.hair }} />
        <View style={{ position: 'absolute', left: -1, top: 1, width: 3, height: 5, backgroundColor: figure.hair }} />
      </View>
      {leg(swing(38, Math.PI, -8), knee(Math.PI), 1)}
      {arm(swing(42), 1)}
    </Animated.View>
  );
}

/**
 * A course drawn as a route. State is carried by line form, not colour alone:
 * solid line + filled stop = done, black ring = current, dashed line + hollow stop = upcoming.
 * The runner glides to the current stop when it changes.
 */
export function RouteLine({ stops }: { stops: RouteStopData[] }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const y = useState(() => new Animated.Value(-1))[0];
  const [tops, setTops] = useState<Record<string, number>>({});
  const nowKey = stops.find((s) => s.state === 'now')?.key;
  const target = nowKey !== undefined ? tops[nowKey] : undefined;
  const placed = React.useRef(false);
  useEffect(() => {
    if (target === undefined) return;
    if (!placed.current || reduced) {
      placed.current = true;
      y.setValue(target + MARK_TOP - 7);
      return;
    }
    Animated.timing(y, { toValue: target + MARK_TOP - 7, duration: 550, easing: Easing.out(Easing.exp), useNativeDriver: true }).start();
  }, [target, reduced, y]);

  return (
    <View accessibilityRole="list">
      {stops.map((s, i) => {
        const last = i === stops.length - 1;
        const nextUp = !last && stops[i + 1].state !== 'done' && s.state !== 'done';
        const lineColor = s.state === 'done' ? brand.route : c.stopUp;
        return (
          <Pressable
            key={s.key}
            onPress={s.onPress}
            disabled={!s.onPress}
            onLayout={(e) => {
              const top = e.nativeEvent.layout.y;
              setTops((t) => (t[s.key] === top ? t : { ...t, [s.key]: top }));
            }}
            accessibilityRole="button"
            accessibilityLabel={`${s.title}, ${s.meta}, ${s.state === 'now' ? 'next stop' : s.state === 'done' ? 'done' : s.state === 'locked' ? 'locked' : 'upcoming'}`}
            style={({ pressed }) => ({ minHeight: 64, paddingLeft: LINE_X + 11 + 14, paddingRight: 8, paddingVertical: 10, justifyContent: 'center', backgroundColor: pressed ? c.surface2 : 'transparent', borderRadius: 10 })}
          >
            {i > 0 ? <StopLine edge="in" dashed={s.state !== 'done'} color={s.state === 'done' ? brand.route : c.stopUp} /> : null}
            {!last ? <StopLine edge="out" dashed={nextUp || s.state === 'now'} color={stops[i + 1].state === 'done' ? brand.route : lineColor} /> : null}
            <StopMark state={s.state} c={c} />
            <Txt variant="title" color={s.state === 'locked' ? c.muted : c.text} numberOfLines={2}>{s.title}</Txt>
            <Txt variant="caption" muted>{s.meta}</Txt>
          </Pressable>
        );
      })}
      {target !== undefined ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 4, top: 0, transform: [{ translateY: y }] }}>
          <Runner />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: brand.orange,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontFamily: font.bold },
});
