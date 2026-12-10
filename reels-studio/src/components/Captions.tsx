import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { CaptionCue } from "../subtitles/captions";
import { colors, fonts } from "../config/theme";

/**
 * Burned-in subtitles: short lines that pop in, with the word being
 * spoken highlighted (karaoke style). Placed above the Reels UI area.
 */
export const Captions: React.FC<{ cues: CaptionCue[]; bottom?: number; inset?: number; fontSize?: number }> = ({ cues, bottom = 400, inset = 70, fontSize = 54 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cue = cues.find((c) => frame >= c.from && frame < c.to);
  if (!cue) return null;
  const enter = spring({ frame: frame - cue.from, fps, config: { damping: 14, stiffness: 220 } });
  const exit = interpolate(frame, [cue.to - 4, cue.to], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div
      style={{
        position: "absolute",
        left: inset,
        right: inset,
        bottom,
        display: "flex",
        justifyContent: "center",
        opacity: exit,
        transform: `translateY(${interpolate(enter, [0, 1], [24, 0])}px) scale(${interpolate(enter, [0, 1], [0.85, 1])})`,
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "0 16px",
          padding: "16px 30px",
          borderRadius: 26,
          background: "rgba(3, 4, 15, 0.62)",
          border: `2px solid ${colors.purple}55`,
          fontFamily: fonts.sans,
          fontWeight: 800,
          fontSize,
          lineHeight: 1.18,
          textAlign: "center",
        }}
      >
        {cue.words.map((w, i) => {
          const active = frame >= w.from && frame < w.to;
          const spoken = frame >= w.from;
          return (
            <span
              key={i}
              style={{
                color: active ? colors.amber : spoken ? colors.text : `${colors.text}99`,
                transform: `scale(${active ? 1.08 : 1})`,
                display: "inline-block",
                textShadow: active ? `0 0 20px ${colors.amber}AA` : "0 3px 10px rgba(0,0,0,0.8)",
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};
