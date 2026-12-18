import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle, Line, Path, Polygon, Rect } from 'react-native-svg';

/**
 * Bottom navigation icons that act out their tab once when it becomes the current tab, the way
 * LinkedIn's Jobs suitcase opens. At rest each one is drawn exactly like the Feather icon it replaces
 * (24-unit grid, 2px round strokes), so the bar looks the same until a tab is picked.
 *
 * Motion rules (DESIGN.md, Navigation):
 * - Only transform and opacity move, on the native driver, so nothing shifts the bar's layout and it
 *   stays smooth on budget Android phones.
 * - Each move is short (about 300 to 450ms) and plays only on the change to this tab, never on launch
 *   and never on a repeat tap of the tab already open.
 * - Leaving a tab stops its move and puts the icon back at rest straight away.
 * - Under Reduce Motion nothing moves; only the colour changes.
 */
export type TabIconName = 'route' | 'courses' | 'reels' | 'games';

const SIZE = 22;
/** Pixels per grid unit: the icons are drawn on Feather's 24-unit grid at 22px. */
const U = SIZE / 24;
const STROKE = { strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;

type IconProps = { color: string; active: boolean; reduced: boolean };
type AnimatedStyle = React.ComponentProps<typeof Animated.View>['style'];

export function TabIcon({ name, ...rest }: IconProps & { name: TabIconName }) {
  switch (name) {
    case 'route':
      return <RouteIcon {...rest} />;
    case 'courses':
      return <CoursesIcon {...rest} />;
    case 'reels':
      return <ReelsIcon {...rest} />;
    case 'games':
      return <GamesIcon {...rest} />;
  }
}

/**
 * Calls `play` when `active` turns on (not on mount), and `reset` when it turns off or the
 * learner turns on Reduce Motion mid-move.
 */
function useOnActivate(active: boolean, reduced: boolean, play: () => Animated.CompositeAnimation, reset: () => void) {
  const was = useRef(active);
  const running = useRef<Animated.CompositeAnimation | null>(null);
  // Kept in refs so the effect only reacts to `active` and `reduced`, not to new closures each render.
  const fns = useRef({ play, reset });
  useEffect(() => {
    fns.current = { play, reset };
  });
  useEffect(() => {
    const turnedOn = active && !was.current;
    was.current = active;
    if (turnedOn && !reduced) {
      running.current?.stop();
      fns.current.reset();
      running.current = fns.current.play();
      running.current.start(() => (running.current = null));
    } else if (!active || reduced) {
      running.current?.stop();
      running.current = null;
      fns.current.reset();
    }
  }, [active, reduced]);
  useEffect(() => () => running.current?.stop(), []);
}

/** One full-size drawing layer of an icon, so each part can move on its own. */
function Layer({ style, children }: { style?: AnimatedStyle; children: React.ReactNode }) {
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: SIZE, height: SIZE }, style]}>
      <Svg width={SIZE} height={SIZE} viewBox="0 0 24 24">
        {children}
      </Svg>
    </Animated.View>
  );
}

const value = (v = 0) => () => new Animated.Value(v);

/**
 * Route (the navigation arrow): it swings left as if finding the way, then springs back to point
 * ahead with a small overshoot, like a sat-nav arrow settling on the next stop.
 */
function RouteIcon({ color, active, reduced }: IconProps) {
  const turn = useState(value())[0];
  const nudge = useState(value())[0];
  useOnActivate(
    active,
    reduced,
    () =>
      Animated.parallel([
        Animated.sequence([
          Animated.timing(turn, { toValue: 1, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.spring(turn, { toValue: 0, friction: 4.5, tension: 170, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.delay(110),
          Animated.timing(nudge, { toValue: 1, duration: 120, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          Animated.timing(nudge, { toValue: 0, duration: 180, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        ]),
      ]),
    () => {
      turn.setValue(0);
      nudge.setValue(0);
    },
  );
  // The arrow points up and right, so "ahead" is a step that way.
  const ahead = nudge.interpolate({ inputRange: [0, 1], outputRange: [0, 2 * U] });
  const up = nudge.interpolate({ inputRange: [0, 1], outputRange: [0, -2 * U] });
  return (
    <View style={{ width: SIZE, height: SIZE }}>
      <Layer
        style={{
          transformOrigin: '50% 50%',
          transform: [
            { translateX: ahead },
            { translateY: up },
            { rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-28deg'] }) },
          ],
        }}
      >
        <Polygon points="3 11 22 2 13 21 11 13 3 11" stroke={color} {...STROKE} />
      </Layer>
    </View>
  );
}

// Feather's book-open, split at the spine so the right page can be turned over.
const LEFT_PAGE = 'M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z';
const RIGHT_PAGE = 'M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z';

/**
 * Courses (the open book): a page lifts off the right side and turns over onto the left, and the
 * book gives a small bounce as it lands. The turned page is the right page mirrored at the spine,
 * so it lands exactly on the left page and then hides.
 */
function CoursesIcon({ color, active, reduced }: IconProps) {
  const flip = useState(value())[0];
  const bounce = useState(value())[0];
  useOnActivate(
    active,
    reduced,
    () =>
      Animated.parallel([
        Animated.timing(flip, { toValue: 1, duration: 360, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(250),
          Animated.timing(bounce, { toValue: 1, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.spring(bounce, { toValue: 0, friction: 5, tension: 200, useNativeDriver: true }),
        ]),
      ]),
    () => {
      flip.setValue(0);
      bounce.setValue(0);
    },
  );
  const book = { transform: [{ scale: bounce.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] };
  return (
    <Animated.View style={[{ width: SIZE, height: SIZE }, book]}>
      <Layer>
        <Path d={LEFT_PAGE} stroke={color} {...STROKE} />
        <Path d={RIGHT_PAGE} stroke={color} {...STROKE} />
      </Layer>
      {/* The turning page: squeezes to the spine (scaleX 1 to 0) and opens out on the left (0 to -1). */}
      <Layer
        style={{
          opacity: flip.interpolate({ inputRange: [0, 0.02, 0.98, 1], outputRange: [0, 1, 1, 0] }),
          transformOrigin: '50% 50%',
          transform: [
            { translateY: flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -1.5 * U, 0] }) },
            { scaleX: flip.interpolate({ inputRange: [0, 1], outputRange: [1, -1] }) },
          ],
        }}
      >
        <Path d={RIGHT_PAGE} stroke={color} {...STROKE} />
      </Layer>
    </Animated.View>
  );
}

/**
 * Reels (the film strip): the strip rolls up one frame, the same way the reels feed moves when a
 * learner swipes to the next video. The sprocket marks repeat every 5 units and the frame line every
 * 10, so after a 10-unit roll the strip looks exactly as it started.
 */
function ReelsIcon({ color, active, reduced }: IconProps) {
  const roll = useState(value())[0];
  useOnActivate(
    active,
    reduced,
    () => Animated.timing(roll, { toValue: 1, duration: 420, easing: Easing.bezier(0.3, 0, 0.15, 1), useNativeDriver: true }),
    () => roll.setValue(0),
  );
  return (
    <View style={{ width: SIZE, height: SIZE }}>
      {/* The window the strip shows through: inside the frame's border, from y 2 to 22. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 2 * U, width: SIZE, height: 20 * U, overflow: 'hidden' }}>
        <Animated.View style={{ position: 'absolute', left: 0, top: -2 * U, transform: [{ translateY: roll.interpolate({ inputRange: [0, 1], outputRange: [0, -10 * U] }) }] }}>
          <Svg width={SIZE} height={36 * U} viewBox="0 0 24 36">
            {[7, 12, 17, 22, 27, 32].map((y) => (
              <React.Fragment key={y}>
                <Line x1={2} y1={y} x2={7} y2={y} stroke={color} {...STROKE} />
                <Line x1={17} y1={y} x2={22} y2={y} stroke={color} {...STROKE} />
              </React.Fragment>
            ))}
            {[12, 22, 32].map((y) => (
              <Line key={y} x1={7} y1={y} x2={17} y2={y} stroke={color} {...STROKE} />
            ))}
          </Svg>
        </Animated.View>
      </View>
      {/* Drawn last so the frame's border covers the marks as they slide under it. */}
      <Layer>
        <Rect x={2} y={2} width={20} height={20} rx={2.18} ry={2.18} stroke={color} {...STROKE} />
        <Line x1={7} y1={2} x2={7} y2={22} stroke={color} {...STROKE} />
        <Line x1={17} y1={2} x2={17} y2={22} stroke={color} {...STROKE} />
      </Layer>
    </View>
  );
}

/**
 * Games (the target): a dart flies in from the top right and hits the bullseye. The rings give a
 * ripple from the centre out as it lands, then the dart fades so the icon is back to the plain target.
 */
function GamesIcon({ color, active, reduced }: IconProps) {
  const fly = useState(value())[0];
  const hit = useState(value())[0];
  const fade = useState(value(1))[0];
  useOnActivate(
    active,
    reduced,
    () =>
      Animated.sequence([
        // Speeding up as it goes, like a throw.
        Animated.timing(fly, { toValue: 1, duration: 170, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.parallel([
          Animated.timing(hit, { toValue: 1, duration: 320, easing: Easing.linear, useNativeDriver: true }),
          Animated.sequence([
            Animated.delay(230),
            Animated.timing(fade, { toValue: 0, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          ]),
        ]),
      ]),
    () => {
      fly.setValue(0);
      hit.setValue(0);
      fade.setValue(1);
    },
  );
  // Each ring dips and recovers a beat after the one inside it.
  const ring = (start: number, depth: number) => ({
    transformOrigin: '50% 50%',
    transform: [
      {
        scale: hit.interpolate({
          inputRange: start > 0 ? [0, start, start + 0.25, start + 0.6] : [0, 0.25, 0.6],
          outputRange: start > 0 ? [1, 1, depth, 1] : [1, depth, 1],
          extrapolate: 'clamp',
          easing: Easing.inOut(Easing.quad),
        }),
      },
    ],
  });
  const dart = {
    // Hidden at rest; shows while it flies and sticks, then fades.
    opacity: Animated.multiply(fly.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 1] }), fade),
    transform: [
      { translateX: fly.interpolate({ inputRange: [0, 1], outputRange: [8 * U, 0] }) },
      { translateY: fly.interpolate({ inputRange: [0, 1], outputRange: [-8 * U, 0] }) },
    ],
  };
  return (
    <View style={{ width: SIZE, height: SIZE }}>
      <Layer style={ring(0.3, 0.88)}>
        <Circle cx={12} cy={12} r={10} stroke={color} {...STROKE} />
      </Layer>
      <Layer style={ring(0.15, 0.84)}>
        <Circle cx={12} cy={12} r={6} stroke={color} {...STROKE} />
      </Layer>
      <Layer style={ring(0, 1.6)}>
        <Circle cx={12} cy={12} r={2} stroke={color} {...STROKE} />
      </Layer>
      <Layer style={dart}>
        <Path d="M12 12L20 4M20 4V1M20 4h3" stroke={color} {...STROKE} />
      </Layer>
    </View>
  );
}
