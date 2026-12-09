import { Easing, interpolate, spring, type SpringConfig } from "remotion";
import { getLength, getPointAtLength, getTangentAtLength } from "@remotion/paths";

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const SPRINGS = {
  gentle: { damping: 200 } as Partial<SpringConfig>,
  pop: { damping: 12, stiffness: 180, mass: 0.6 } as Partial<SpringConfig>,
  bouncy: { damping: 9, stiffness: 140, mass: 0.7 } as Partial<SpringConfig>,
  snappy: { damping: 20, stiffness: 260 } as Partial<SpringConfig>,
};

/** 0 → 1 spring that starts at `delay` frames. */
export const springIn = (
  frame: number,
  fps: number,
  delay = 0,
  config: Partial<SpringConfig> = SPRINGS.gentle,
  durationInFrames?: number,
) => spring({ frame: frame - delay, fps, config, durationInFrames });

/** Smooth 0 → 1 between two frames. */
export const progress = (frame: number, start: number, end: number, easing = Easing.bezier(0.45, 0, 0.2, 1)) =>
  interpolate(frame, [start, end], [0, 1], { ...clamp, easing });

/** Fade in at the start and out at the end of a window. */
export const fadeInOut = (frame: number, from: number, to: number, fade = 10) =>
  interpolate(frame, [from, from + fade, to - fade, to], [0, 1, 1, 0], clamp);

/** Gentle up/down drift for floating things. */
export const float = (frame: number, amplitude = 10, period = 90, phase = 0) =>
  Math.sin(((frame + phase) / period) * Math.PI * 2) * amplitude;

/** Number of characters of `text` visible for a typewriter effect. */
export const typed = (text: string, frame: number, start: number, charsPerSecond = 18, fps = 30) =>
  text.slice(0, Math.max(0, Math.floor(((frame - start) / fps) * charsPerSecond)));

/** Blinking caret: visible half of each second. */
export const caretOn = (frame: number, fps = 30) => Math.floor(frame / (fps / 2)) % 2 === 0;

/** Position and heading along an SVG path for motion-path animation. */
export const pointOnPath = (path: string, t: number) => {
  const length = getLength(path);
  const at = Math.max(0, Math.min(1, t)) * length;
  const point = getPointAtLength(path, at);
  const tangent = getTangentAtLength(path, at);
  return {
    x: point?.x ?? 0,
    y: point?.y ?? 0,
    angle: tangent ? (Math.atan2(tangent.y, tangent.x) * 180) / Math.PI : 0,
  };
};

/** Deterministic pseudo-random number in [0, 1) for a seed. */
export const random01 = (seed: number) => {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Keyframed value: [[frame, value], ...] with eased interpolation. */
export const keyframes = (frame: number, frames: Array<[number, number]>, easing = Easing.bezier(0.45, 0, 0.2, 1)) =>
  interpolate(
    frame,
    frames.map(([f]) => f),
    frames.map(([, v]) => v),
    { ...clamp, easing },
  );
