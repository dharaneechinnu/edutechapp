import React from "react";
import { colors, fonts } from "../config/theme";

/** One token: the text piece and, below it, the number the model sees. */
export const TokenChip: React.FC<{
  text: string;
  id?: number | string;
  color: string;
  /** 0..1 reveal of the number under the token. */
  idReveal?: number;
  fontSize?: number;
  glow?: number;
  style?: React.CSSProperties;
}> = ({ text, id, color, idReveal = 0, fontSize = 52, glow = 1, style }) => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, ...style }}>
    <div
      style={{
        padding: `${fontSize * 0.28}px ${fontSize * 0.4}px`,
        borderRadius: fontSize * 0.36,
        background: `${color}2E`,
        border: `3px solid ${color}`,
        boxShadow: `0 0 ${26 * glow}px ${color}88, inset 0 0 18px ${color}33`,
        fontFamily: fonts.mono,
        fontWeight: 700,
        fontSize,
        color: colors.text,
        whiteSpace: "pre",
      }}
    >
      {text.replace(/ /g, "·")}
    </div>
    {id !== undefined ? (
      <div
        style={{
          fontFamily: fonts.mono,
          fontWeight: 800,
          fontSize: fontSize * 0.62,
          color,
          opacity: idReveal,
          transform: `translateY(${(1 - idReveal) * -20}px) scale(${0.7 + idReveal * 0.3})`,
          textShadow: `0 0 16px ${color}`,
        }}
      >
        {id}
      </div>
    ) : null}
  </div>
);
