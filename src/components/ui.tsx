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
import Svg, { Circle, Path } from 'react-native-svg';
import { CONTENT_MAX, TABLET, TABLET_MAX, useLayout } from '@/layout/useLayout';
import { useApp, useColors } from '@/store/AppStore';
import { brand, font, radius } from '@/theme/tokens';

export type IconName = React.ComponentProps<typeof Feather>['name'];

// ---------- text ----------
type Variant = 'display' | 'h1' | 'h2' | 'h3' | 'title' | 'body' | 'bodyStrong' | 'small' | 'caption' | 'overline';
const variants: Record<Variant, TextStyle> = {
  display: { fontFamily: font.display, fontSize: 34, lineHeight: 38 },
  h1: { fontFamily: font.display, fontSize: 28, lineHeight: 33 },
  h2: { fontFamily: font.display, fontSize: 22, lineHeight: 27 },
  h3: { fontFamily: font.display, fontSize: 19, lineHeight: 24 },
  title: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: font.semibold, fontSize: 15, lineHeight: 21 },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  overline: { fontFamily: font.bold, fontSize: 11.5, lineHeight: 14, letterSpacing: 1.2, textTransform: 'uppercase' },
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
  const { isDark } = useApp();
  return (
    <View
      style={[
        { backgroundColor: c.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: c.lineSoft },
        !isDark && { shadowColor: '#101828', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
        style,
      ]}
    >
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
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'outline' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const off = disabled || loading;
  const bg = variant === 'primary' ? (disabled ? c.lineSoft : brand.primary) : variant === 'danger' ? (disabled ? c.lineSoft : c.danger) : 'transparent';
  const fg = variant === 'primary' || variant === 'danger' ? (disabled ? c.dim : '#FFFFFF') : variant === 'ghost' ? c.primaryText : c.text;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off }}
      onPress={off ? undefined : onPress}
      style={[
        { height: 56, borderRadius: radius.md, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 18 },
        variant === 'outline' && { borderWidth: 1.5, borderColor: c.line },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Feather name={icon} size={18} color={fg} /> : null}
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
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg ?? c.surface, borderWidth: bg ? 0 : 1, borderColor: c.lineSoft, alignItems: 'center', justifyContent: 'center' }}
    >
      <Feather name={icon} size={19} color={color ?? c.text} />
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

export function SectionHeader({ title, action, onAction, style }: { title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <Row style={[{ justifyContent: 'space-between', marginTop: 26, marginBottom: 12 }, style]}>
      <Txt variant="h3">{title}</Txt>
      {action ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button">
          <Txt variant="title" color={c.primaryText} style={{ fontSize: 13.5 }}>{action}</Txt>
        </Pressable>
      ) : null}
    </Row>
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
        height: 40,
        paddingHorizontal: 15,
        borderRadius: 20,
        borderWidth: 1.5,
        borderColor: selected ? c.text : c.line,
        backgroundColor: selected ? c.text : 'transparent',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
      }}
    >
      {icon ? <Feather name={icon} size={15} color={selected ? c.bg : c.text} /> : null}
      <Txt variant="caption" color={selected ? c.bg : c.text} style={{ fontSize: 13, fontFamily: font.semibold }}>{label}</Txt>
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

export function ProgressBar({ value, height = 6, color = brand.primary, track }: { value: number; height?: number; color?: string; track?: string }) {
  const c = useColors();
  const anim = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(anim, { toValue: Math.max(0, Math.min(1, value)), duration: 600, useNativeDriver: false }).start();
  }, [value, anim]);
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track ?? c.lineSoft, overflow: 'hidden' }}>
      <Animated.View style={{ height, borderRadius: height / 2, backgroundColor: color, width: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

export function Pill({ label, bg, fg, icon }: { label: string; bg: string; fg: string; icon?: IconName }) {
  return (
    <View style={{ alignSelf: 'flex-start', height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      {icon ? <Feather name={icon} size={12} color={fg} /> : null}
      <Txt variant="caption" color={fg} style={{ fontFamily: font.bold, fontSize: 11.5 }}>{label}</Txt>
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
export function LogoMark({ size = 40, tile = true, inverted = false }: { size?: number; tile?: boolean; inverted?: boolean }) {
  const stroke = tile ? (inverted ? brand.primary : '#FFFFFF') : brand.primary;
  const mark = (
    <Svg width={tile ? size * 0.58 : size} height={tile ? size * 0.58 : size} viewBox="0 0 24 24">
      <Path d="M17.2 7.4A6.6 6.6 0 1 0 17.2 16.6" fill="none" stroke={stroke} strokeWidth={3.2} strokeLinecap="round" />
      <Circle cx={17.7} cy={12} r={1.9} fill={brand.orangeBright} />
    </Svg>
  );
  if (!tile) return mark;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.29, backgroundColor: inverted ? '#FFFFFF' : brand.primary, alignItems: 'center', justifyContent: 'center' }}>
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
              ? { backgroundColor: c.surface, borderRadius: 24, padding: 24, gap: 14, width: '100%', maxWidth: 520, maxHeight: '85%' }
              : { backgroundColor: c.surface, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 20, paddingTop: 12, paddingBottom: insets.bottom + 24, gap: 14 }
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
