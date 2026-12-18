import React from 'react';
import Svg, { Circle, G, Line, Path, Polygon, Polyline, Rect } from 'react-native-svg';

/**
 * The bottom bar's icons, drawn in 24-unit boxes like Feather's. Each is 40 wide (the viewBox starts at -8) so the
 * Games arrow can start outside the target. `on` is the selected look: filled, so it reads without colour alone.
 */
export type TabIconId = 'home' | 'courses' | 'reels' | 'games';

export const ICON_W = 40;
export const ICON_H = 24;
const VIEW = '-8 0 40 24';

type P = { color: string; on: boolean };

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <Svg width={ICON_W} height={ICON_H} viewBox={VIEW} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </Svg>
  );
}

export function HomeIcon({ color, on }: P) {
  return (
    <Frame>
      <Polygon points="3 11 22 2 13 21 11 13 3 11" stroke={color} fill={on ? color : 'none'} />
    </Frame>
  );
}

export function CoursesIcon({ color, on }: P) {
  const fill = on ? color : 'none';
  return (
    <Frame>
      <Path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" stroke={color} fill={fill} fillOpacity={0.2} />
      <Path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" stroke={color} fill={fill} fillOpacity={0.2} />
    </Frame>
  );
}

export function ReelsIcon({ color, on }: P) {
  return (
    <Frame>
      <Rect x={2} y={2} width={20} height={20} rx={2.18} stroke={color} fill={on ? color : 'none'} fillOpacity={0.2} />
      <Line x1={7} y1={2} x2={7} y2={22} stroke={color} strokeDasharray="3 3" />
      <Line x1={17} y1={2} x2={17} y2={22} stroke={color} strokeDasharray="3 3" />
      <Line x1={2} y1={12} x2={22} y2={12} stroke={color} />
    </Frame>
  );
}

/** Drawn on top of the film strip when selected; it pops in on a tap. */
export function PlayMark({ color }: { color: string }) {
  return (
    <Frame>
      <Polygon points="10 8.5 16 12 10 15.5" stroke={color} fill={color} strokeWidth={1} />
    </Frame>
  );
}

export function GamesIcon({ color, on }: P) {
  return (
    <Frame>
      <Circle cx={12} cy={12} r={10} stroke={color} />
      <Circle cx={12} cy={12} r={6} stroke={color} />
      <Circle cx={12} cy={12} r={2} stroke={color} fill={on ? color : 'none'} />
    </Frame>
  );
}

/** The arrow that lands in the Games target; it flies in on a tap and stays while Games is selected. */
export function ArrowMark({ color }: { color: string }) {
  return (
    <Frame>
      <G>
        <Line x1={-7} y1={12} x2={11} y2={12} stroke={color} strokeWidth={2.2} />
        <Polyline points="-7 12 -10 9.5 -5 9.5 -7 12 -10 14.5 -5 14.5" stroke={color} strokeWidth={1.6} />
      </G>
    </Frame>
  );
}

/** The ripple that spreads from the target when the arrow lands. */
export function RippleMark({ color }: { color: string }) {
  return (
    <Frame>
      <Circle cx={12} cy={12} r={8} stroke={color} strokeWidth={1.6} />
    </Frame>
  );
}
