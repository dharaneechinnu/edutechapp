import React from "react";
import { useCurrentFrame } from "remotion";
import { colors } from "../../config/theme";

export type CatLook = { fur: string; stripe: string; space: string; eyes: string };

/** Different "seeds" give different cats. */
export const LOOKS: CatLook[] = [
  { fur: "#F59E0B", stripe: "#B45309", space: "#1E1B4B", eyes: "#34D399" },
  { fur: "#9CA3AF", stripe: "#4B5563", space: "#0C2A4A", eyes: "#FBBF24" },
  { fur: "#F5F5F4", stripe: "#D6D3D1", space: "#3B0764", eyes: "#60A5FA" },
  { fur: "#292524", stripe: "#0C0A09", space: "#134E4A", eyes: "#FDE047" },
];

/** The illustration the "model" generates: a cat in a space helmet. */
const Art: React.FC<{ look: CatLook; helmet: number; cat: number }> = ({ look, helmet, cat }) => (
  <svg viewBox="0 0 400 400" width="100%" height="100%">
    <defs>
      <radialGradient id={`sp-${look.space}`} cx="50%" cy="35%" r="75%">
        <stop offset="0%" stopColor={look.space} stopOpacity={1} />
        <stop offset="100%" stopColor="#020617" />
      </radialGradient>
    </defs>
    <rect width={400} height={400} fill={`url(#sp-${look.space})`} />
    {[[40, 50], [340, 70], [300, 30], [70, 300], [360, 250], [120, 120], [260, 340], [30, 180]].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 3 : 2} fill="#fff" opacity={0.8} />
    ))}
    <circle cx={350} cy={350} r={60} fill={colors.purple} opacity={0.5} />
    <g opacity={cat}>
      {/* space suit */}
      <path d="M 90 400 Q 100 290 200 285 Q 300 290 310 400 Z" fill="#E5E7EB" />
      <rect x={170} y={320} width={60} height={40} rx={8} fill="#3B82F6" />
      <circle cx={185} cy={340} r={5} fill="#F87171" />
      <circle cx={215} cy={340} r={5} fill="#34D399" />
      {/* head */}
      <path d="M 120 150 L 135 80 L 180 125 Z" fill={look.fur} />
      <path d="M 280 150 L 265 80 L 220 125 Z" fill={look.fur} />
      <path d="M 135 140 L 140 100 L 165 128 Z" fill="#F9A8D4" />
      <path d="M 265 140 L 260 100 L 235 128 Z" fill="#F9A8D4" />
      <ellipse cx={200} cy={195} rx={92} ry={82} fill={look.fur} />
      <path d="M 200 115 L 192 140 M 200 115 L 208 140 M 180 120 L 178 138 M 220 120 L 222 138" stroke={look.stripe} strokeWidth={7} strokeLinecap="round" />
      <ellipse cx={165} cy={190} rx={17} ry={21} fill={look.eyes} />
      <ellipse cx={235} cy={190} rx={17} ry={21} fill={look.eyes} />
      <ellipse cx={165} cy={192} rx={6} ry={15} fill="#0B0B0B" />
      <ellipse cx={235} cy={192} rx={6} ry={15} fill="#0B0B0B" />
      <circle cx={170} cy={184} r={4} fill="#fff" />
      <circle cx={240} cy={184} r={4} fill="#fff" />
      <path d="M 192 222 L 208 222 L 200 232 Z" fill="#F472B6" />
      <path d="M 200 232 Q 192 244 182 240 M 200 232 Q 208 244 218 240" stroke="#1F2937" strokeWidth={3} fill="none" strokeLinecap="round" />
      <path d="M 120 215 L 165 225 M 118 232 L 165 232 M 280 215 L 235 225 M 282 232 L 235 232" stroke="#F8FAFC" strokeWidth={2.5} opacity={0.8} />
    </g>
    {/* helmet */}
    <g opacity={helmet}>
      <circle cx={200} cy={185} r={132} fill="#93C5FD" fillOpacity={0.12} stroke="#E0F2FE" strokeWidth={12} />
      <path d="M 120 110 Q 150 75 200 70" stroke="#fff" strokeWidth={10} strokeLinecap="round" fill="none" opacity={0.7} />
      <rect x={110} y={300} width={180} height={26} rx={13} fill="#CBD5E1" />
    </g>
  </svg>
);

/**
 * The cat astronaut seen through a given amount of noise (0 = clean image,
 * 1 = pure static). The static flickers every frame, like real sampling.
 */
export const NoisyImage: React.FC<{
  size: number;
  noise: number;
  look?: CatLook;
  helmet?: number;
  cat?: number;
  seed?: number;
  style?: React.CSSProperties;
  glow?: string;
}> = ({ size, noise, look = LOOKS[0], helmet = 1, cat = 1, seed = 1, style, glow = colors.violet }) => {
  const frame = useCurrentFrame();
  const n = Math.max(0, Math.min(1, noise));
  const id = `noise-${seed}-${size}`;
  return (
    <div style={{ position: "absolute", width: size, height: size, borderRadius: 28, overflow: "hidden", border: `4px solid ${glow}`, boxShadow: `0 0 40px ${glow}66`, background: "#000", ...style }}>
      <div style={{ position: "absolute", inset: 0, filter: `blur(${n * n * 18}px) saturate(${1 - n * 0.6})`, opacity: 1 - n * 0.55 }}>
        <Art look={look} helmet={helmet} cat={cat} />
      </div>
      <svg width={size} height={size} style={{ position: "absolute", inset: 0, opacity: Math.min(1, n * 1.15), mixBlendMode: n > 0.85 ? "normal" : "screen" }}>
        <filter id={id}>
          <feTurbulence type="fractalNoise" baseFrequency={0.75} numOctaves={2} seed={(frame * 7 + seed * 13) % 997} />
          <feColorMatrix type="saturate" values="0.15" />
        </filter>
        <rect width={size} height={size} filter={`url(#${id})`} />
      </svg>
    </div>
  );
};
