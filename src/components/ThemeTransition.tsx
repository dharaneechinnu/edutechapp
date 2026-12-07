import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet } from 'react-native';

const WEB_STYLE_ID = 'curiomate-theme-transition';
const DURATION = 380;

let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((v) => (reduceMotion = v))
  .catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => (reduceMotion = v));

/**
 * Call right before changing the theme. On the web every colour then eases to its new value
 * (a real CSS transition on background, text, border and icon colours). Phones get the
 * cross-fade from <ThemeTransition /> instead. Does nothing when the learner asks for less motion.
 */
export function beginThemeTransition() {
  if (Platform.OS !== 'web' || reduceMotion || typeof document === 'undefined') return;
  document.getElementById(WEB_STYLE_ID)?.remove();
  const style = document.createElement('style');
  style.id = WEB_STYLE_ID;
  style.textContent = `*, *::before, *::after {
    transition: background-color ${DURATION}ms cubic-bezier(0.22, 1, 0.36, 1),
      color ${DURATION}ms cubic-bezier(0.22, 1, 0.36, 1),
      border-color ${DURATION}ms cubic-bezier(0.22, 1, 0.36, 1),
      fill ${DURATION}ms cubic-bezier(0.22, 1, 0.36, 1),
      stroke ${DURATION}ms cubic-bezier(0.22, 1, 0.36, 1) !important;
  }`;
  document.head.appendChild(style);
  setTimeout(() => style.remove(), DURATION + 120);
}

/**
 * Native theme change: the old background is laid over the app the moment the colours flip,
 * then fades away, so the screen dissolves into the new theme instead of snapping.
 * Mount once, above the navigator.
 */
export function ThemeTransition({ isDark, bg }: { isDark: boolean; bg: string }) {
  const [seen, setSeen] = useState(isDark);
  const [lastBg, setLastBg] = useState(bg);
  const [cover, setCover] = useState<{ color: string; at: number } | null>(null);
  const [fade] = useState(() => new Animated.Value(0));

  // Compare during render so the cover is in the very frame the new colours land in.
  if (isDark !== seen) {
    setSeen(isDark);
    if (Platform.OS !== 'web' && !reduceMotion) setCover((p) => ({ color: lastBg, at: (p?.at ?? 0) + 1 }));
  }
  if (bg !== lastBg) setLastBg(bg);

  useEffect(() => {
    if (!cover) return;
    fade.setValue(1);
    Animated.timing(fade, { toValue: 0, duration: DURATION, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => setCover(null));
  }, [cover, fade]);

  if (!cover) return null;
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: cover.color, opacity: fade }]} />;
}
