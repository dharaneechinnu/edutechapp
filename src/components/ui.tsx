import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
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
import Svg, { Path, Rect } from 'react-native-svg';
import { CONTENT_MAX, TABLET, TABLET_MAX, useLayout } from '@/layout/useLayout';
import { useApp, useColors } from '@/store/AppStore';
import { brand, font, radius } from '@/theme/tokens';

export type IconName = React.ComponentProps<typeof Feather>['name'];

// ---------- text ----------
type Variant = 'display' | 'h1' | 'h2' | 'h3' | 'title' | 'body' | 'bodyStrong' | 'small' | 'caption' | 'overline' | 'mono';
// Serif for headlines (h1 and up), Plex Sans for reading, Plex Mono for labels and numbers.
const variants: Record<Variant, TextStyle> = {
  display: { fontFamily: font.display, fontSize: 44, lineHeight: 46, letterSpacing: -0.6 },
  h1: { fontFamily: font.display, fontSize: 36, lineHeight: 40, letterSpacing: -0.4 },
  h2: { fontFamily: font.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.2 },
  h3: { fontFamily: font.semibold, fontSize: 17, lineHeight: 23, letterSpacing: -0.2 },
  title: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 23 },
  bodyStrong: { fontFamily: font.medium, fontSize: 15, lineHeight: 21 },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 19 },
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  overline: { fontFamily: font.mono, fontSize: 11, lineHeight: 14, letterSpacing: 1.3, textTransform: 'uppercase' },
  mono: { fontFamily: font.monoRegular, fontSize: 12.5, lineHeight: 17 },
};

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

export function Tap({ style, children, scaleTo = 0.97, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; scaleTo?: number; children?: React.ReactNode }) {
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
  if (outer.width !== undefined) inner.width = '100%';
  if (outer.flex !== undefined || outer.flexGrow !== undefined) inner.flexGrow = 1;
  return (
    <Pressable
      {...rest}
      style={outer}
      onPressIn={(e) => { to(scaleTo); rest.onPressIn?.(e); }}
      onPressOut={(e) => { to(1); rest.onPressOut?.(e); }}
      // Mouse users get a light lift on hover (web and iPad pointer); touch never fires these.
      onHoverIn={(e) => { setHover(true); rest.onHoverIn?.(e); }}
      onHoverOut={(e) => { setHover(false); rest.onHoverOut?.(e); }}
    >
      <Animated.View style={[inner, { transform: [{ scale }] }, hover && !rest.disabled ? { opacity: 0.9 } : null, rest.disabled ? { opacity: 0.55 } : null]}>{children}</Animated.View>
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
  // Hairline rule, no drop shadow: the paper look.
  return <View style={[{ backgroundColor: c.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: c.lineSoft }, style]}>{children}</View>;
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
  onPress?: () => void;
  variant?: 'primary' | 'outline' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  /** A brand colour for a primary button (e.g. an in-app message's theme). Text is white. */
  fill?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const off = disabled || loading;
  // Primary is ink on paper (and paper on ink in dark mode): the vermilion accent is kept for progress and highlights.
  const bg = variant === 'primary' ? (disabled ? c.surface2 : fill ?? c.text) : variant === 'danger' ? (disabled ? c.surface2 : c.danger) : 'transparent';
  const fg = variant === 'primary' ? (disabled ? c.dim : fill ? '#FFFFFF' : c.bg) : variant === 'danger' ? (disabled ? c.dim : '#FFFFFF') : variant === 'ghost' ? c.primaryText : c.text;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off }}
      onPress={off ? undefined : onPress}
      style={[
        { height: 52, borderRadius: radius.md, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10, paddingHorizontal: 20 },
        variant === 'outline' && { borderWidth: 1, borderColor: c.text },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Feather name={icon} size={18} color={fg} /> : null}
      <Txt variant="title" color={fg} style={{ fontSize: 15.5, letterSpacing: 0.1 }}>{label}</Txt>
      {variant === 'primary' && !loading && !icon ? <Feather name="arrow-right" size={17} color={fg} /> : null}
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
  // Editorial section head: optional mono index, serif title, a hairline, and a mono action.
  return (
    <View style={[{ marginTop: 34, marginBottom: 14, gap: 10 }, style]}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Row gap={10} style={{ alignItems: 'baseline', flexShrink: 1 }}>
          {index ? <Txt variant="overline" color={c.primaryText}>{index}</Txt> : null}
          <Txt variant="h2" style={{ fontSize: 26, lineHeight: 30 }} accessibilityRole="header">{title}</Txt>
        </Row>
        {action ? (
          <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button" accessibilityLabel={action} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: 4 }}>
            <Txt variant="overline" color={c.text}>{action}</Txt>
            <Feather name="arrow-up-right" size={13} color={c.text} />
          </Pressable>
        ) : null}
      </Row>
      <View style={{ height: 1, backgroundColor: c.line }} />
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
        height: 34,
        paddingHorizontal: 12,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: selected ? c.text : c.line,
        backgroundColor: selected ? c.text : 'transparent',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      }}
    >
      {icon ? <Feather name={icon} size={15} color={selected ? c.bg : c.text} /> : null}
      <Txt variant="mono" color={selected ? c.bg : c.text2} style={{ fontSize: 12.5, fontFamily: font.mono }}>{label}</Txt>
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
    <View style={{ alignSelf: 'flex-start', height: 24, paddingHorizontal: 8, borderRadius: radius.sm - 2, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      {icon ? <Feather name={icon} size={11} color={fg} /> : null}
      <Txt variant="overline" color={fg} style={{ fontSize: 10.5, letterSpacing: 0.8 }}>{label}</Txt>
    </View>
  );
}

export function FadeIn({ delay = 0, children, style }: { delay?: number; children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 380, delay, useNativeDriver: true }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

// ---------- brand mark ----------
/** The mark: a lowercase "c" drawn as an open bracket, with a vermilion text cursor. */
export function LogoMark({ size = 40, tile = true, inverted = false }: { size?: number; tile?: boolean; inverted?: boolean }) {
  const stroke = tile ? (inverted ? brand.ink : brand.paper) : brand.ink;
  const mark = (
    <Svg width={tile ? size * 0.62 : size} height={tile ? size * 0.62 : size} viewBox="0 0 24 24">
      <Path d="M16.4 6.6A7 7 0 1 0 16.4 17.4" fill="none" stroke={stroke} strokeWidth={2.6} strokeLinecap="square" />
      <Rect x={17.6} y={8.6} width={3} height={6.8} fill={brand.primary} />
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
  const { toastMsg, colors: c } = useApp();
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
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: brand.green, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name="check" size={14} color="#FFFFFF" />
      </View>
      <Txt variant="bodyStrong" color={c.bg} style={{ flex: 1, fontSize: 14 }}>{toastMsg}</Txt>
    </Animated.View>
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
