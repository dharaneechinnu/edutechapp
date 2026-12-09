import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SPRINGS, springIn } from "../animations";
import { colors, fonts } from "../config/theme";

export type Candidate = { token: string; p: number };

/**
 * Next-token probabilities as horizontal bars. Bars grow one by one,
 * then the winner is highlighted and the rest dim.
 */
export const ProbabilityBars: React.FC<{
  candidates: Candidate[];
  delay?: number;
  stagger?: number;
  /** Frame when the winning bar is picked. */
  pickAt?: number;
  width?: number;
  style?: React.CSSProperties;
}> = ({ candidates, delay = 0, stagger = 6, pickAt = Infinity, width = 860, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const max = Math.max(...candidates.map((c) => c.p));
  const picked = springIn(frame, fps, pickAt, SPRINGS.pop);
  return (
    <div style={{ position: "absolute", width, display: "flex", flexDirection: "column", gap: 26, ...style }}>
      {candidates.map((c, i) => {
        const grow = springIn(frame, fps, delay + i * stagger, { damping: 18, stiffness: 90 });
        const isWinner = c.p === max;
        const dim = isWinner ? 1 : interpolate(picked, [0, 1], [1, 0.35]);
        const barColor = isWinner ? colors.cyan : [colors.violet, colors.blue, colors.purple, colors.sky][i % 4];
        const shown = Math.round(c.p * 100 * grow);
        return (
          <div
            key={c.token}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 24,
              opacity: dim * Math.min(1, grow * 2),
              transform: `scale(${isWinner ? 1 + picked * 0.06 : 1})`,
              transformOrigin: "0% 50%",
            }}
          >
            <div
              style={{
                width: 250,
                textAlign: "right",
                fontFamily: fonts.mono,
                fontWeight: 700,
                fontSize: 44,
                color: isWinner && picked > 0.5 ? colors.cyan : colors.text,
                whiteSpace: "pre",
              }}
            >
              “{c.token}”
            </div>
            <div style={{ flex: 1, height: 58, borderRadius: 18, background: `${colors.navyLight}`, overflow: "hidden", position: "relative" }}>
              <div
                style={{
                  width: `${(c.p / max) * 100 * grow}%`,
                  height: "100%",
                  borderRadius: 18,
                  background: `linear-gradient(90deg, ${barColor}AA, ${barColor})`,
                  boxShadow: isWinner ? `0 0 ${20 + picked * 30}px ${barColor}` : "none",
                }}
              />
            </div>
            <div style={{ width: 120, fontFamily: fonts.mono, fontWeight: 800, fontSize: 40, color: barColor }}>{shown}%</div>
          </div>
        );
      })}
    </div>
  );
};
