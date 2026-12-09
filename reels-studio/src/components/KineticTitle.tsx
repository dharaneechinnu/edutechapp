import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SPRINGS, springIn } from "../animations";
import { colors, fonts, gradients } from "../config/theme";

type Props = {
  text: string;
  delay?: number;
  /** Frames between each word. */
  stagger?: number;
  fontSize?: number;
  /** Words (case-insensitive, punctuation ignored) drawn in the brand gradient. */
  highlight?: string[];
  align?: "left" | "center";
  style?: React.CSSProperties;
};

/** Headline whose words spring up one after another, with gradient highlights. */
export const KineticTitle: React.FC<Props> = ({
  text,
  delay = 0,
  stagger = 4,
  fontSize = 96,
  highlight = [],
  align = "center",
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const marks = highlight.map((h) => h.toLowerCase());
  return (
    <div
      style={{
        position: "absolute",
        display: "flex",
        flexWrap: "wrap",
        justifyContent: align === "center" ? "center" : "flex-start",
        gap: `0 ${fontSize * 0.26}px`,
        fontFamily: fonts.sans,
        fontWeight: 900,
        fontSize,
        lineHeight: 1.08,
        letterSpacing: -fontSize * 0.025,
        color: colors.text,
        textAlign: align,
        ...style,
      }}
    >
      {text.split(" ").map((word, i) => {
        const s = springIn(frame, fps, delay + i * stagger, SPRINGS.pop);
        const isMark = marks.includes(word.toLowerCase().replace(/[^\w]/g, ""));
        return (
          <span
            key={`${word}-${i}`}
            style={{
              display: "inline-block",
              transform: `translateY(${interpolate(s, [0, 1], [fontSize * 0.7, 0])}px) scale(${interpolate(s, [0, 1], [0.6, 1])}) rotate(${interpolate(s, [0, 1], [-8, 0])}deg)`,
              opacity: Math.min(1, s * 1.4),
              ...(isMark
                ? {
                    backgroundImage: gradients.brand,
                    WebkitBackgroundClip: "text",
                    backgroundClip: "text",
                    color: "transparent",
                    filter: `drop-shadow(0 0 18px ${colors.purple}AA)`,
                  }
                : { textShadow: `0 6px 30px ${colors.bgDeep}` }),
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
};
