import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SPRINGS, springIn } from "../animations";
import { colors, fonts } from "../config/theme";

/** "STEP 2 · TOKENS" pill that slides in at the top of a scene. */
export const StepBadge: React.FC<{
  step?: number;
  label: string;
  accent?: string;
  delay?: number;
  top?: number;
}> = ({ step, label, accent = colors.cyan, delay = 4, top = 270 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = springIn(frame, fps, delay, SPRINGS.snappy);
  return (
    <div
      style={{
        position: "absolute",
        top,
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        opacity: s,
        transform: `translateY(${interpolate(s, [0, 1], [-40, 0])}px)`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 18,
          padding: "14px 30px",
          borderRadius: 999,
          border: `2px solid ${accent}`,
          background: `${accent}1F`,
          boxShadow: `0 0 30px ${accent}55`,
          fontFamily: fonts.mono,
          fontSize: 32,
          fontWeight: 700,
          letterSpacing: 3,
          color: colors.text,
          textTransform: "uppercase",
        }}
      >
        {step !== undefined ? <span style={{ color: accent }}>Step {step}</span> : null}
        {step !== undefined ? <span style={{ color: colors.dim }}>·</span> : null}
        <span>{label}</span>
      </div>
    </div>
  );
};
