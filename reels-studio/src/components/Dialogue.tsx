import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { SceneLine } from "../reels/SceneContext";
import { useScene } from "../reels/SceneContext";
import { lineWords } from "../subtitles/captions";
import { colors, fonts } from "../config/theme";

export type BubbleAnchor = {
  /** Where the bubble sits: its bottom edge grows upward from here. */
  left?: number;
  right?: number;
  bottom: number;
  width: number;
  /** Horizontal position of the tail, in px from the bubble's left edge. */
  tailX: number;
};

/**
 * Comic-style conversation: the line being spoken appears in a bubble
 * pointing at its speaker, with words lighting up as they are said.
 * When the next line starts, the old bubble pops away.
 */
export const Dialogue: React.FC<{
  anchors: Record<string, BubbleAnchor>;
  fontSize?: number;
  /** Hide all bubbles before this frame (for a scene's opening moment). */
  hideBefore?: number;
  /** Pop the last bubble away this many frames after its line ends (default: keep it). */
  clearLastAfter?: number;
}> = ({ anchors, fontSize = 46, hideBefore = 0, clearLastAfter }) => {
  const { lines, speakers } = useScene();
  const frame = useCurrentFrame();
  if (frame < hideBefore) return null;
  return (
    <>
      {lines.map((line, i) => {
        const next = lines[i + 1];
        if (frame < line.from - 2) return null;
        const exitAt = next ? next.from : clearLastAfter !== undefined ? line.from + line.frames + clearLastAfter : undefined;
        if (exitAt !== undefined && frame > exitAt + 8) return null;
        const anchor = anchors[line.speaker];
        if (!anchor) return null;
        const speaker = speakers[line.speaker];
        return (
          <Bubble
            key={line.key}
            line={line}
            anchor={anchor}
            exitAt={exitAt}
            color={speaker?.color ?? colors.violet}
            name={speaker?.name ?? line.speaker}
            fontSize={fontSize}
          />
        );
      })}
    </>
  );
};

const Bubble: React.FC<{
  line: SceneLine;
  anchor: BubbleAnchor;
  exitAt?: number;
  color: string;
  name: string;
  fontSize: number;
}> = ({ line, anchor, exitAt, color, name, fontSize }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - line.from + 2, fps, config: { damping: 11, stiffness: 190, mass: 0.6 } });
  const exit = exitAt === undefined ? 0 : interpolate(frame, [exitAt, exitAt + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const words = lineWords(line.text, line.from, line.frames);
  const origin = `${anchor.tailX}px 100%`;
  return (
    <div
      style={{
        position: "absolute",
        left: anchor.left,
        right: anchor.right,
        bottom: anchor.bottom,
        width: anchor.width,
        transform: `scale(${enter * (1 - exit * 0.4)}) translateY(${exit * -30}px)`,
        transformOrigin: origin,
        opacity: Math.min(1, enter * 1.6) * (1 - exit),
      }}
    >
      <div
        style={{
          position: "relative",
          padding: "30px 34px 28px",
          borderRadius: 38,
          background: `linear-gradient(150deg, #FFFFFF, #E9E7FF)`,
          border: `5px solid ${color}`,
          boxShadow: `0 0 0 6px ${colors.bg}, 0 0 50px ${color}88, 0 18px 40px rgba(0,0,0,0.45)`,
          fontFamily: fonts.sans,
          fontWeight: 800,
          fontSize,
          lineHeight: 1.22,
          color: colors.bg,
        }}
      >
        <div
          style={{
            position: "absolute",
            top: -28,
            left: 26,
            padding: "6px 20px",
            borderRadius: 999,
            background: color,
            color: colors.bg,
            fontSize: 26,
            fontWeight: 900,
            letterSpacing: 1.5,
            textTransform: "uppercase",
            boxShadow: `0 0 0 5px ${colors.bg}`,
          }}
        >
          {name}
        </div>
        <span style={{ display: "flex", flexWrap: "wrap", gap: `0 ${fontSize * 0.26}px` }}>
          {words.map((w, i) => {
            const spoken = frame >= w.from;
            const pop = spring({ frame: frame - w.from, fps, config: { damping: 12, stiffness: 300 } });
            const emphasis = /[!?]/.test(w.text) || /^[A-Z0-9+]{2,}/.test(w.text);
            return (
              <span
                key={i}
                style={{
                  display: "inline-block",
                  opacity: spoken ? 1 : 0.28,
                  color: spoken && emphasis ? color : colors.bg,
                  transform: `translateY(${spoken ? (1 - pop) * 10 : 0}px) scale(${spoken ? 0.9 + pop * 0.1 : 0.96})`,
                  filter: spoken && emphasis ? `drop-shadow(0 0 6px ${color}88)` : "none",
                }}
              >
                {w.text}
              </span>
            );
          })}
        </span>
        <svg width={64} height={50} style={{ position: "absolute", left: anchor.tailX - 32, bottom: -44, overflow: "visible" }}>
          <path d="M 6 0 L 40 46 L 58 0 Z" fill="#ECEAFF" stroke={color} strokeWidth={5} strokeLinejoin="round" />
          <rect x={3} y={-8} width={58} height={10} fill="#ECEAFF" />
        </svg>
      </div>
    </div>
  );
};
