import React from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, KineticTitle } from "../../components";
import { useReelTheme } from "../../config/reelTheme";
import { colors, fonts } from "../../config/theme";
import { Sfx, useScene } from "../SceneContext";
import { Stage } from "./Stage";

/**
 * Small building blocks shared by the conversation reels, so each scene
 * only describes what is special about its topic.
 */

const clampOpts = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Springs its children in at `at` (scale + rise) and optionally out at `out`. */
export const Appear: React.FC<{
  at: number;
  out?: number;
  from?: "up" | "down" | "left" | "right" | "scale";
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ at, out, from = "up", style, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < at - 1) return null;
  const s = spring({ frame: frame - at, fps, config: { damping: 12, stiffness: 170, mass: 0.7 } });
  const o = out === undefined ? 0 : interpolate(frame, [out, out + 8], [0, 1], clampOpts);
  if (o >= 1) return null;
  const d = (1 - s) * 70;
  const move =
    from === "up" ? `translateY(${d}px)` : from === "down" ? `translateY(${-d}px)` : from === "left" ? `translateX(${-d * 2}px)` : from === "right" ? `translateX(${d * 2}px)` : "";
  return (
    <div style={{ position: "absolute", ...style, opacity: Math.min(1, s * 1.5) * (1 - o), transform: `${move} scale(${from === "scale" ? s : 0.85 + 0.15 * s}) ${style?.transform ?? ""}` }}>
      {children}
    </div>
  );
};

export const pill = (color: string, size = 28): React.CSSProperties => ({
  padding: `${size * 0.32}px ${size * 0.7}px`,
  borderRadius: size * 0.55,
  background: `${color}2E`,
  border: `3px solid ${color}`,
  boxShadow: `0 0 22px ${color}88`,
  fontFamily: fonts.mono,
  fontWeight: 800,
  fontSize: size,
  color: colors.text,
  whiteSpace: "nowrap",
});

/** A pill that travels from one point to another (with an optional arc). */
export const Flyer: React.FC<{
  from: [number, number];
  to: [number, number];
  start: number;
  duration?: number;
  arc?: number;
  color?: string;
  size?: number;
  children: React.ReactNode;
  /** Keep it parked at the end point after it arrives. */
  stay?: boolean;
}> = ({ from, to, start, duration = 22, arc = 0, color = colors.cyan, size = 28, children, stay = false }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [start, start + duration], [0, 1], { ...clampOpts, easing: Easing.bezier(0.5, 0, 0.3, 1) });
  if (frame < start || (!stay && t >= 1)) return null;
  const x = from[0] + (to[0] - from[0]) * t;
  const y = from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * arc;
  return <div style={{ position: "absolute", left: x, top: y, transform: "translate(-50%, -50%)", ...pill(color, size) }}>{children}</div>;
};

/** Neon card with an optional heading. */
export const Card: React.FC<{
  title?: string;
  color?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ title, color = colors.violet, style, children }) => {
  const t = useReelTheme();
  return (
    <div
      style={{
        position: "absolute",
        borderRadius: 30,
        padding: "22px 26px",
        background: `linear-gradient(160deg, ${t.bg[2]}F0, ${t.bg[0]}F0)`,
        border: `3px solid ${color}AA`,
        boxShadow: `0 0 40px ${color}44`,
        color: colors.text,
        fontFamily: fonts.sans,
        ...style,
      }}
    >
      {title ? <div style={{ fontFamily: fonts.mono, fontWeight: 800, fontSize: 24, color, letterSpacing: 2, textTransform: "uppercase", marginBottom: 10 }}>{title}</div> : null}
      {children}
    </div>
  );
};

/** Text typed in from `start` at `cps` characters per second, with a caret. */
export const TypeText: React.FC<{ text: string; start: number; cps?: number; caret?: boolean; color?: string }> = ({ text, start, cps = 30, caret = true, color }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = Math.max(0, Math.floor(((frame - start) / fps) * cps));
  const done = n >= text.length;
  return (
    <span style={{ color, whiteSpace: "pre-wrap" }}>
      {text.slice(0, n)}
      {caret && (!done || Math.floor(frame / 15) % 2 === 0) && frame >= start ? <span style={{ color: colors.cyan }}>▌</span> : null}
    </span>
  );
};

/** Rubber stamp that thumps onto the screen. */
export const Stamp: React.FC<{ text: string; at: number; color?: string; style?: React.CSSProperties; rotate?: number; size?: number }> = ({
  text,
  at,
  color = colors.red,
  style,
  rotate = -12,
  size = 64,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < at) return null;
  const s = spring({ frame: frame - at, fps, config: { damping: 10, stiffness: 300 } });
  return (
    <div
      style={{
        position: "absolute",
        padding: "10px 26px",
        border: `8px solid ${color}`,
        borderRadius: 18,
        color,
        fontFamily: fonts.sans,
        fontWeight: 900,
        fontSize: size,
        letterSpacing: 4,
        textTransform: "uppercase",
        background: `${colors.bg}CC`,
        transform: `rotate(${rotate}deg) scale(${interpolate(s, [0, 1], [2.4, 1])})`,
        opacity: Math.min(1, s * 2),
        boxShadow: `0 0 40px ${color}66`,
        ...style,
      }}
    >
      {text}
    </div>
  );
};

/** Section heading at the top of a scene. */
export const Heading: React.FC<{ text: string; color?: string; at?: number; top?: number; size?: number }> = ({ text, color = colors.cyan, at = 2, top = 240, size = 56 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - at, fps, config: { damping: 14, stiffness: 160 } });
  return (
    <div
      style={{
        position: "absolute",
        top,
        left: 60,
        right: 60,
        textAlign: "center",
        fontFamily: fonts.sans,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1.08,
        color,
        textShadow: `0 0 30px ${color}88`,
        opacity: s,
        transform: `translateY(${(1 - s) * -30}px)`,
      }}
    >
      {text}
    </div>
  );
};

/** Labelled box used as a node in system diagrams (app, server, DNS…). */
export const Node: React.FC<{
  label: string;
  sub?: string;
  icon?: React.ReactNode;
  color?: string;
  x: number;
  y: number;
  w?: number;
  active?: boolean;
}> = ({ label, sub, icon, color = colors.violet, x, y, w = 230, active = false }) => {
  const frame = useCurrentFrame();
  const t = useReelTheme();
  const glow = active ? 30 + Math.sin(frame / 4) * 14 : 18;
  return (
    <div
      style={{
        position: "absolute",
        left: x - w / 2,
        top: y,
        width: w,
        padding: "18px 12px",
        borderRadius: 26,
        textAlign: "center",
        background: `linear-gradient(160deg, ${t.bg[2]}, ${t.bg[0]})`,
        border: `3px solid ${color}`,
        boxShadow: `0 0 ${glow}px ${color}${active ? "CC" : "55"}`,
        transform: `scale(${active ? 1.05 : 1})`,
      }}
    >
      {icon ? <div style={{ fontSize: 56, lineHeight: 1.1, fontFamily: fonts.sans, fontWeight: 900, color }}>{icon}</div> : null}
      <div style={{ fontFamily: fonts.sans, fontWeight: 800, fontSize: 30, color: colors.text }}>{label}</div>
      {sub ? <div style={{ fontFamily: fonts.mono, fontSize: 21, color: colors.muted, marginTop: 4 }}>{sub}</div> : null}
    </div>
  );
};

/** Simple straight connector between two points, drawing itself in. */
export const Wire: React.FC<{ from: [number, number]; to: [number, number]; at: number; color?: string; dashed?: boolean }> = ({ from, to, at, color = colors.violet, dashed = true }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [at, at + 14], [0, 1], clampOpts);
  if (p <= 0) return null;
  const x2 = from[0] + (to[0] - from[0]) * p;
  const y2 = from[1] + (to[1] - from[1]) * p;
  return (
    <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", pointerEvents: "none" }}>
      <line x1={from[0]} y1={from[1]} x2={x2} y2={y2} stroke={color} strokeWidth={5} strokeOpacity={0.7} strokeDasharray={dashed ? "12 12" : undefined} strokeDashoffset={-frame * 2} strokeLinecap="round" />
    </svg>
  );
};

export type RecapItem = { title: string; sub?: string; color: string };

/**
 * Standard closing scene: big rule-of-thumb title, recap cards (numbered
 * steps or chips), and a follow button. Line 0 is Tokki's summary, line 1
 * Arjun's reaction (he gives a thumbs up).
 */
export const RecapOutro: React.FC<{
  title: string;
  highlight: string[];
  items: RecapItem[];
  mode?: "steps" | "chips";
  cta?: string;
  hueA?: string;
  hueB?: string;
}> = ({ title, highlight, items, mode = "steps", cta = "Follow for more dev tips", hueA, hueB }) => {
  const { frame, line, durationInFrames } = useScene();
  const theme = useReelTheme();
  const { fps } = useVideoConfig();
  const thanks = line(1).from;
  const ctaAt = Math.max(thanks + line(1).frames + 14, durationInFrames - 40);
  const cols = mode === "steps" ? Math.min(items.length, 4) : 0;
  const w = mode === "steps" ? (940 - (cols - 1) * 20) / cols : 0;
  return (
    <AbsoluteFill>
      <Background hueA={hueA} hueB={hueB} />
      <KineticTitle text={title} highlight={highlight} delay={4} fontSize={80} style={{ top: 240, left: 60, right: 60 }} />
      <div style={{ position: "absolute", top: 470, left: 70, right: 70, display: "flex", flexWrap: "wrap", gap: mode === "steps" ? 20 : 14, justifyContent: "center" }}>
        {items.map((it, i) => {
          const s = spring({ frame: frame - 24 - i * 6, fps, config: { damping: 11, stiffness: 200 } });
          return mode === "steps" ? (
            <div
              key={it.title}
              style={{
                width: w,
                padding: "20px 10px",
                borderRadius: 28,
                textAlign: "center",
                background: `linear-gradient(160deg, ${it.color}33, ${theme.bg[1]}EE)`,
                border: `3px solid ${it.color}`,
                boxShadow: `0 0 30px ${it.color}55`,
                transform: `scale(${s})`,
                opacity: s,
              }}
            >
              <div style={{ margin: "0 auto 8px", width: 58, height: 58, borderRadius: 29, background: it.color, color: colors.bg, fontFamily: fonts.sans, fontWeight: 900, fontSize: 34, lineHeight: "58px" }}>{i + 1}</div>
              <div style={{ fontFamily: fonts.sans, fontWeight: 900, fontSize: items.length > 3 ? 32 : 38, color: colors.text }}>{it.title}</div>
              {it.sub ? <div style={{ fontFamily: fonts.mono, fontWeight: 600, fontSize: 21, color: colors.muted, marginTop: 4 }}>{it.sub}</div> : null}
            </div>
          ) : (
            <div key={it.title} style={{ ...pill(it.color, 30), transform: `scale(${s})`, opacity: s }}>
              {it.title}
              {it.sub ? <span style={{ color: colors.muted, fontWeight: 600, fontSize: 22, marginLeft: 10 }}>{it.sub}</span> : null}
            </div>
          );
        })}
      </div>
      {frame >= ctaAt ? (
        <div style={{ position: "absolute", top: 860, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
          <div
            style={{
              padding: "16px 40px",
              borderRadius: 999,
              background: `linear-gradient(90deg, ${theme.tokki.accent[0]}, ${theme.tokki.accent[1]})`,
              fontFamily: fonts.sans,
              fontWeight: 800,
              fontSize: 38,
              color: colors.text,
              boxShadow: `0 0 ${30 + Math.sin(frame / 5) * 14}px ${theme.tokki.glow}`,
              transform: `scale(${spring({ frame: frame - ctaAt, fps, config: { damping: 9 } })})`,
            }}
          >
            {cta}
          </div>
        </div>
      ) : null}
      <Stage arjun={frame >= thanks ? "excited" : "happy"} arjunPose={frame >= thanks ? "thumbsUp" : "none"} tokki={frame >= thanks ? "excited" : "happy"} tokkiWaving={frame >= ctaAt} arjunLook={[0.5, -0.4]} clearLastAfter={10} />
      <Sfx at={thanks} sound="pop" volume={0.45} />
      <Sfx at={ctaAt} sound="ding" volume={0.45} />
    </AbsoluteFill>
  );
};

/**
 * useScene() plus two shortcuts for timing animation to the conversation:
 * at(i, f) is the frame a fraction f into line i; end(i) is when it finishes.
 */
export const useBeats = () => {
  const s = useScene();
  const at = (i: number, f = 0) => s.line(i).from + Math.round(s.line(i).frames * f);
  const end = (i: number) => s.line(i).from + s.line(i).frames;
  return { ...s, at, end };
};

/** 0→1 between two frames, clamped and eased. */
export const ramp = (frame: number, a: number, b: number) => interpolate(frame, [a, b], [0, 1], { ...clampOpts, easing: Easing.bezier(0.4, 0, 0.2, 1) });
