import React from "react";
import { useCurrentFrame } from "remotion";
import { colors } from "../config/theme";

/**
 * Glowing AI core: a pulsing nucleus inside counter-rotating rings,
 * with orbiting data points. `intensity` 0..1 drives speed and glow.
 */
export const AIBrain: React.FC<{ size?: number; intensity?: number; label?: string; style?: React.CSSProperties }> = ({
  size = 520,
  intensity = 0.6,
  label = "AI",
  style,
}) => {
  const frame = useCurrentFrame();
  const speed = 0.6 + intensity * 2.4;
  const pulse = 0.85 + 0.15 * Math.sin((frame / 5) * (0.5 + intensity));
  const c = 200;
  const rings = [
    { r: 170, dash: "6 18", color: colors.violet, dir: 1, w: 4 },
    { r: 140, dash: "40 14 6 14", color: colors.blue, dir: -1.4, w: 6 },
    { r: 108, dash: "2 10", color: colors.cyan, dir: 2, w: 5 },
  ];
  return (
    <svg width={size} height={size} viewBox="0 0 400 400" style={{ position: "absolute", overflow: "visible", ...style }}>
      <defs>
        <radialGradient id="coreGrad" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#fff" />
          <stop offset="35%" stopColor={colors.cyan} />
          <stop offset="75%" stopColor={colors.purple} />
          <stop offset="100%" stopColor={colors.purple} stopOpacity={0} />
        </radialGradient>
        <filter id="brainGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="8" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <circle cx={c} cy={c} r={190} fill={colors.purple} opacity={0.08 + intensity * 0.12} />
      {rings.map((ring, i) => (
        <circle
          key={i}
          cx={c}
          cy={c}
          r={ring.r}
          fill="none"
          stroke={ring.color}
          strokeWidth={ring.w}
          strokeDasharray={ring.dash}
          strokeLinecap="round"
          opacity={0.75}
          filter="url(#brainGlow)"
          transform={`rotate(${frame * speed * ring.dir} ${c} ${c})`}
        />
      ))}
      {new Array(8).fill(0).map((_, i) => {
        const a = (i / 8) * Math.PI * 2 + (frame * speed) / 40;
        const r = 150 + Math.sin(frame / 12 + i) * 8;
        return (
          <circle
            key={i}
            cx={c + Math.cos(a) * r}
            cy={c + Math.sin(a) * r}
            r={6}
            fill={i % 2 ? colors.pink : colors.cyan}
            filter="url(#brainGlow)"
          />
        );
      })}
      {/* neuron lines inside the core */}
      {new Array(10).fill(0).map((_, i) => {
        const a = (i / 10) * Math.PI * 2 + Math.sin(frame / 30 + i) * 0.2;
        return (
          <line
            key={`l${i}`}
            x1={c}
            y1={c}
            x2={c + Math.cos(a) * 92}
            y2={c + Math.sin(a) * 92}
            stroke={colors.sky}
            strokeOpacity={0.25 + 0.35 * Math.abs(Math.sin(frame / 8 + i))}
            strokeWidth={3}
          />
        );
      })}
      <circle cx={c} cy={c} r={74 * pulse} fill="url(#coreGrad)" filter="url(#brainGlow)" />
      <text
        x={c}
        y={c + 16}
        textAnchor="middle"
        fontFamily="Inter, sans-serif"
        fontWeight={900}
        fontSize={46}
        fill={colors.bg}
      >
        {label}
      </text>
    </svg>
  );
};
