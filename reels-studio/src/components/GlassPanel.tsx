import React from "react";
import { colors } from "../config/theme";

/** Frosted, neon-edged card used for every panel in the reels. */
export const GlassPanel: React.FC<{
  children?: React.ReactNode;
  accent?: string;
  style?: React.CSSProperties;
}> = ({ children, accent = colors.purple, style }) => (
  <div
    style={{
      position: "absolute",
      borderRadius: 40,
      background: `linear-gradient(160deg, ${colors.navyLight}D9, ${colors.bg}E6)`,
      border: `2px solid ${accent}99`,
      boxShadow: `0 0 50px ${accent}40, inset 0 1px 0 rgba(255,255,255,0.12)`,
      ...style,
    }}
  >
    {children}
  </div>
);
