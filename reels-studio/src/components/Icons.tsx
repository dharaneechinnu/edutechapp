import React from "react";
import { useCurrentFrame } from "remotion";
import { colors, fonts } from "../config/theme";

/** Browser window with a URL bar; children are the page. */
export const BrowserWindow: React.FC<{
  url?: string;
  width?: number;
  height?: number;
  /** 0..1 loading bar under the URL bar; undefined hides it. */
  loading?: number;
  accent?: string;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ url = "myblog.dev/posts", width = 940, height = 460, loading, accent = colors.violet, children, style }) => (
  <div
    style={{
      position: "absolute",
      width,
      height,
      borderRadius: 30,
      overflow: "hidden",
      background: "#0B1033",
      border: `3px solid ${accent}AA`,
      boxShadow: `0 0 60px ${accent}55, 0 30px 60px rgba(0,0,0,0.5)`,
      ...style,
    }}
  >
    <div style={{ height: 76, display: "flex", alignItems: "center", gap: 12, padding: "0 24px", background: "#151B4D" }}>
      {[colors.red, colors.amber, colors.green].map((c) => (
        <div key={c} style={{ width: 18, height: 18, borderRadius: 9, background: c }} />
      ))}
      <div
        style={{
          marginLeft: 16,
          flex: 1,
          height: 44,
          borderRadius: 22,
          background: "#0B1033",
          display: "flex",
          alignItems: "center",
          padding: "0 22px",
          fontFamily: fonts.mono,
          fontSize: 24,
          color: colors.muted,
        }}
      >
        {url}
      </div>
    </div>
    {loading !== undefined ? (
      <div style={{ height: 8, background: "#ffffff14" }}>
        <div style={{ width: `${loading * 100}%`, height: "100%", background: accent, boxShadow: `0 0 16px ${accent}` }} />
      </div>
    ) : null}
    <div style={{ position: "relative", height: height - 84 }}>{children}</div>
  </div>
);

/** Spinning loader ring. */
export const Spinner: React.FC<{ size?: number; color?: string; style?: React.CSSProperties }> = ({ size = 120, color = colors.violet, style }) => {
  const frame = useCurrentFrame();
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ position: "absolute", ...style }}>
      <circle cx={50} cy={50} r={40} stroke="#ffffff1A" strokeWidth={10} fill="none" />
      <circle
        cx={50}
        cy={50}
        r={40}
        stroke={color}
        strokeWidth={10}
        fill="none"
        strokeLinecap="round"
        strokeDasharray="70 200"
        transform={`rotate(${frame * 14} 50 50)`}
      />
    </svg>
  );
};

/** Server rack with blinking lights. */
export const ServerIcon: React.FC<{ size?: number; label?: string; accent?: string; busy?: boolean; style?: React.CSSProperties }> = ({
  size = 220,
  label,
  accent = colors.violet,
  busy = false,
  style,
}) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "absolute", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, ...style }}>
      <svg width={size} height={size * 1.1} viewBox="0 0 200 220">
        {[0, 1, 2].map((i) => {
          const on = busy ? (frame + i * 3) % 6 < 3 : (frame + i * 20) % 60 < 40;
          return (
            <g key={i}>
              <rect x={20} y={20 + i * 64} width={160} height={52} rx={14} fill={colors.navyLight} stroke={accent} strokeWidth={4} />
              <circle cx={48} cy={46 + i * 64} r={8} fill={on ? colors.green : "#2B3570"} />
              <circle cx={74} cy={46 + i * 64} r={8} fill={on ? colors.amber : "#2B3570"} />
              {[0, 1, 2, 3].map((j) => (
                <rect key={j} x={104 + j * 16} y={34 + i * 64} width={8} height={24} rx={3} fill={accent} opacity={0.5} />
              ))}
            </g>
          );
        })}
      </svg>
      {label ? <div style={{ fontFamily: fonts.mono, fontWeight: 700, fontSize: 30, color: colors.text }}>{label}</div> : null}
    </div>
  );
};
