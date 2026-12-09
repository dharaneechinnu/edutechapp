import React from "react";
import { useCurrentFrame } from "remotion";
import { colors, fonts } from "../config/theme";

/** Stacked-disk database icon with scanning light rows. */
export const Database: React.FC<{ width?: number; label?: string; accent?: string; style?: React.CSSProperties }> = ({
  width = 260,
  label,
  accent = colors.blue,
  style,
}) => {
  const frame = useCurrentFrame();
  const disks = [0, 1, 2];
  return (
    <div style={{ position: "absolute", display: "flex", flexDirection: "column", alignItems: "center", gap: 16, ...style }}>
      <svg width={width} height={width * 1.15} viewBox="0 0 200 230" style={{ overflow: "visible" }}>
        {disks.map((d) => {
          const y = 40 + d * 62;
          const lit = 0.3 + 0.7 * Math.max(0, Math.sin((frame - d * 8) / 10));
          return (
            <g key={d}>
              <path d={`M 20 ${y} L 20 ${y + 50} A 80 24 0 0 0 180 ${y + 50} L 180 ${y} Z`} fill={colors.navyLight} stroke={accent} strokeWidth={4} />
              <ellipse cx={100} cy={y} rx={80} ry={24} fill={colors.navy} stroke={accent} strokeWidth={4} />
              <rect x={40} y={y + 26} width={60} height={8} rx={4} fill={accent} opacity={lit} />
              <circle cx={150} cy={y + 30} r={6} fill={colors.cyan} opacity={lit} />
            </g>
          );
        })}
      </svg>
      {label ? (
        <div style={{ fontFamily: fonts.mono, fontWeight: 700, fontSize: 28, color: colors.muted, textAlign: "center" }}>{label}</div>
      ) : null}
    </div>
  );
};
