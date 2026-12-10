import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { random01 } from "../animations";
import { colors, fonts } from "../config/theme";

/**
 * Shakes its children after each "hit" frame, decaying quickly, like a
 * camera taking an impact.
 */
export const ScreenShake: React.FC<{ hits: number[]; strength?: number; children: React.ReactNode }> = ({ hits, strength = 26, children }) => {
  const frame = useCurrentFrame();
  let x = 0;
  let y = 0;
  let r = 0;
  for (const hit of hits) {
    const t = frame - hit;
    if (t < 0 || t > 18) continue;
    const decay = Math.exp(-t / 5) * strength;
    x += Math.sin(t * 2.7 + hit) * decay;
    y += Math.cos(t * 3.3 + hit) * decay * 0.8;
    r += Math.sin(t * 2.1) * decay * 0.04;
  }
  return <AbsoluteFill style={{ transform: `translate(${x}px, ${y}px) rotate(${r}deg)` }}>{children}</AbsoluteFill>;
};

/** Manga-style radial speed lines bursting from a point, for big moments. */
export const SpeedLines: React.FC<{ from: number; to: number; cx?: number; cy?: number; color?: string; count?: number }> = ({
  from,
  to,
  cx = 540,
  cy = 900,
  color = "#ffffff",
  count = 70,
}) => {
  const frame = useCurrentFrame();
  const rays = useMemo(
    () => new Array(count).fill(0).map((_, i) => ({ a: (i / count) * Math.PI * 2 + random01(i) * 0.08, w: 4 + random01(i + 50) * 14, inner: 260 + random01(i + 99) * 220 })),
    [count],
  );
  if (frame < from || frame > to) return null;
  const opacity = interpolate(frame, [from, from + 3, to - 6, to], [0, 0.9, 0.7, 0]);
  const flicker = frame % 2 === 0 ? 1 : 0.85;
  return (
    <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: opacity * flicker }}>
      {rays.map((ray, i) => {
        const inner = ray.inner + ((frame * 7 + i * 13) % 60);
        const outer = 2000;
        const dx = Math.cos(ray.a);
        const dy = Math.sin(ray.a);
        const px = -dy * ray.w;
        const py = dx * ray.w;
        return (
          <path
            key={i}
            d={`M ${cx + dx * inner} ${cy + dy * inner} L ${cx + dx * outer + px} ${cy + dy * outer + py} L ${cx + dx * outer - px} ${cy + dy * outer - py} Z`}
            fill={color}
            opacity={0.35}
          />
        );
      })}
    </svg>
  );
};

/** Huge word that slams onto the screen with a shockwave ring. */
export const ImpactText: React.FC<{
  text: string;
  at: number;
  /** How long it stays, in frames. */
  hold?: number;
  color?: string;
  fontSize?: number;
  top?: number;
  rotate?: number;
}> = ({ text, at, hold = 40, color = colors.amber, fontSize = 230, top = 640, rotate = -6 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < at || frame > at + hold + 10) return null;
  const s = spring({ frame: frame - at, fps, config: { damping: 9, stiffness: 260, mass: 0.7 } });
  const out = interpolate(frame, [at + hold, at + hold + 10], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ring = interpolate(frame - at, [0, 16], [0, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: 540 - 300 * ring * 2,
          top: top + fontSize * 0.55 - 300 * ring * 2,
          width: 1200 * ring,
          height: 1200 * ring,
          borderRadius: "50%",
          border: `${18 * (1 - ring)}px solid ${color}`,
          opacity: 1 - ring,
        }}
      />
      <div
        style={{
          position: "absolute",
          top,
          left: 0,
          right: 0,
          textAlign: "center",
          fontFamily: fonts.sans,
          fontWeight: 900,
          fontSize,
          letterSpacing: -fontSize * 0.04,
          color,
          WebkitTextStroke: `10px ${colors.bg}`,
          paintOrder: "stroke fill",
          textShadow: `0 0 60px ${color}, 12px 12px 0 ${colors.bg}`,
          transform: `scale(${interpolate(s, [0, 1], [3, 1])}) rotate(${rotate}deg)`,
          opacity: Math.min(1, s * 2) * out,
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};

/** Full-frame colour flash at impact moments. */
export const Flash: React.FC<{ at: number; color?: string; length?: number }> = ({ at, color = "#ffffff", length = 8 }) => {
  const frame = useCurrentFrame();
  if (frame < at || frame > at + length) return null;
  return <AbsoluteFill style={{ background: color, opacity: interpolate(frame, [at, at + length], [0.7, 0]) }} />;
};

/** Number that rolls from one value to another, with a pop when it lands. */
export const RollingCounter: React.FC<{
  from: number;
  to: number;
  start: number;
  end: number;
  label?: string;
  color?: string;
  fontSize?: number;
  suffix?: string;
  decimals?: number;
  style?: React.CSSProperties;
}> = ({ from, to, start, end, label, color = colors.red, fontSize = 120, suffix = "", decimals = 0, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = interpolate(frame, [start, end], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 3) });
  const value = from + (to - from) * p;
  const land = spring({ frame: frame - end, fps, config: { damping: 8, stiffness: 220 } });
  const scale = frame >= end ? 1 + (1 - land) * 0.3 : 1 + Math.sin(frame) * 0.02 * (p < 1 ? 1 : 0);
  return (
    <div style={{ position: "absolute", display: "flex", flexDirection: "column", alignItems: "center", ...style }}>
      {label ? (
        <div style={{ fontFamily: fonts.mono, fontWeight: 700, fontSize: 28, letterSpacing: 3, color: colors.muted, textTransform: "uppercase" }}>{label}</div>
      ) : null}
      <div
        style={{
          fontFamily: fonts.mono,
          fontWeight: 800,
          fontSize,
          lineHeight: 1.05,
          color,
          textShadow: `0 0 30px ${color}`,
          transform: `scale(${scale})`,
        }}
      >
        {value.toFixed(decimals)}
        {suffix}
      </div>
    </div>
  );
};

/** Burst of confetti from a point, falling with gravity. */
export const Confetti: React.FC<{ at: number; x?: number; y?: number; count?: number }> = ({ at, x = 540, y = 700, count = 90 }) => {
  const frame = useCurrentFrame();
  const pieces = useMemo(
    () =>
      new Array(count).fill(0).map((_, i) => ({
        angle: random01(i * 3) * Math.PI * 2,
        speed: 14 + random01(i * 5) * 26,
        spin: (random01(i * 7) - 0.5) * 30,
        color: [colors.amber, colors.pink, colors.cyan, colors.green, colors.violet][i % 5],
        w: 10 + random01(i * 11) * 14,
      })),
    [count],
  );
  const t = frame - at;
  if (t < 0 || t > 80) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {pieces.map((p, i) => {
        const px = x + Math.cos(p.angle) * p.speed * t * 0.9;
        const py = y + Math.sin(p.angle) * p.speed * t * 0.9 + 0.9 * t * t;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: px,
              top: py,
              width: p.w,
              height: p.w * 0.5,
              background: p.color,
              transform: `rotate(${p.spin * t}deg)`,
              opacity: interpolate(t, [60, 80], [1, 0], { extrapolateLeft: "clamp" }),
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
