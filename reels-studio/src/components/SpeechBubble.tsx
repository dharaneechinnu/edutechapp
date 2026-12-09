import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { SPRINGS, springIn } from "../animations";
import { colors, fonts } from "../config/theme";

type Props = {
  children: React.ReactNode;
  /** Frame (in the scene) when the bubble pops in. */
  delay?: number;
  /** Which side the tail points to. */
  tail?: "left" | "right" | "bottom-left" | "bottom-right";
  accent?: string;
  width?: number;
  fontSize?: number;
  style?: React.CSSProperties;
};

/** Comic-style speech bubble that pops in with a bouncy spring. */
export const SpeechBubble: React.FC<Props> = ({
  children,
  delay = 0,
  tail = "bottom-left",
  accent = colors.violet,
  width = 520,
  fontSize = 44,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = springIn(frame, fps, delay, SPRINGS.pop);
  const origin = tail === "left" ? "0% 50%" : tail === "right" ? "100% 50%" : tail === "bottom-left" ? "15% 100%" : "85% 100%";
  const tailStyle: React.CSSProperties =
    tail === "left"
      ? { left: -22, top: "50%", marginTop: -18, borderWidth: "18px 24px 18px 0", borderColor: `transparent ${accent} transparent transparent` }
      : tail === "right"
        ? { right: -22, top: "50%", marginTop: -18, borderWidth: "18px 0 18px 24px", borderColor: `transparent transparent transparent ${accent}` }
        : {
            bottom: -26,
            [tail === "bottom-left" ? "left" : "right"]: 60,
            borderWidth: "26px 18px 0 18px",
            borderColor: `${accent} transparent transparent transparent`,
          };
  return (
    <div
      style={{
        position: "absolute",
        width,
        padding: "28px 36px",
        borderRadius: 36,
        background: `linear-gradient(135deg, ${colors.navyLight}F2, ${colors.navy}F2)`,
        border: `3px solid ${accent}`,
        boxShadow: `0 0 40px ${accent}66, inset 0 0 30px ${accent}22`,
        color: colors.text,
        fontFamily: fonts.sans,
        fontWeight: 700,
        fontSize,
        lineHeight: 1.25,
        transform: `scale(${s})`,
        transformOrigin: origin,
        opacity: Math.min(1, s * 1.5),
        ...style,
      }}
    >
      {children}
      <div style={{ position: "absolute", width: 0, height: 0, borderStyle: "solid", ...tailStyle }} />
    </div>
  );
};
