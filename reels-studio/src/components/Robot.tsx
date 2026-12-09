import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { float } from "../animations";
import { colors } from "../config/theme";

export type RobotExpression = "neutral" | "happy" | "surprised" | "thinking" | "excited";

type Props = {
  /** Rendered width in px; height follows the 400:520 artwork. */
  size?: number;
  expression?: RobotExpression;
  /** Animate the mouth as if speaking. */
  talking?: boolean;
  /** Wave the right arm. */
  waving?: boolean;
  /** Raise both arms (celebration). */
  armsUp?: number;
  /** Where the eyes look, -1..1 on each axis. */
  lookX?: number;
  lookY?: number;
  /** Colour of the eyes, antenna and chest light. */
  glowColor?: string;
  /** Turn off the idle hover. */
  still?: boolean;
  style?: React.CSSProperties;
};

const EYE_L = { x: 158, y: 168 };
const EYE_R = { x: 242, y: 168 };

/**
 * "Tokki", the friendly robot guide. Pure SVG, so it stays crisp at any
 * size, and every part is driven by the current frame: blinking, talking,
 * waving, hovering and expressions.
 */
export const Robot: React.FC<Props> = ({
  size = 420,
  expression = "neutral",
  talking = false,
  waving = false,
  armsUp = 0,
  lookX = 0,
  lookY = 0,
  glowColor = colors.cyan,
  still = false,
  style,
}) => {
  const frame = useCurrentFrame();
  const hover = still ? 0 : float(frame, 12, 70);
  const tilt = still ? 0 : float(frame, 2.2, 110, 20);

  // Blink every ~2.8s for 6 frames (not while surprised: eyes wide open).
  const blinkPhase = frame % 84;
  const blink = expression === "surprised" ? 1 : interpolate(blinkPhase, [0, 3, 6], [1, 0.1, 1], { extrapolateRight: "clamp" });

  const mouthOpen = talking ? 0.25 + 0.75 * Math.abs(Math.sin(frame / 2.6) * Math.cos(frame / 5.3)) : 0;
  const waveAngle = waving ? -62 + Math.sin(frame / 4) * 24 : interpolate(armsUp, [0, 1], [18, -58]);
  const leftArm = interpolate(armsUp, [0, 1], [-18, 58]) + (armsUp > 0 ? Math.sin(frame / 5) * 8 * armsUp : 0);
  const eyeDx = lookX * 12;
  const eyeDy = lookY * 9;
  const antennaPulse = 0.6 + 0.4 * Math.sin(frame / 6);
  const chestPulse = 0.55 + 0.45 * Math.sin(frame / 9);

  const eye = (cx: number, cy: number, side: "l" | "r") => {
    const x = cx + eyeDx;
    const y = cy + eyeDy;
    const common = { fill: glowColor, filter: "url(#robotGlow)" };
    switch (expression) {
      case "happy":
      case "excited":
        return (
          <path
            d={`M ${x - 22} ${y + 8} Q ${x} ${y - 22} ${x + 22} ${y + 8}`}
            stroke={glowColor}
            strokeWidth={10}
            strokeLinecap="round"
            fill="none"
            filter="url(#robotGlow)"
          />
        );
      case "surprised":
        return (
          <g>
            <circle cx={x} cy={y} r={22} {...common} />
            <circle cx={x + 6} cy={y - 7} r={6} fill="#fff" opacity={0.85} />
          </g>
        );
      case "thinking":
        return (
          <g transform={`translate(${x} ${y}) scale(1 ${blink})`}>
            <rect x={-13} y={-18} width={26} height={side === "l" ? 30 : 36} rx={13} {...common} />
          </g>
        );
      default:
        return (
          <g transform={`translate(${x} ${y}) scale(1 ${blink})`}>
            <rect x={-14} y={-24} width={28} height={48} rx={14} {...common} />
            <circle cx={5} cy={-10} r={5} fill="#fff" opacity={0.8} />
          </g>
        );
    }
  };

  const mouth = () => {
    const mx = 200 + eyeDx * 0.5;
    const my = 216 + eyeDy * 0.4;
    if (talking) {
      return <rect x={mx - 20} y={my - 4 - mouthOpen * 9} width={40} height={8 + mouthOpen * 18} rx={10} fill={glowColor} filter="url(#robotGlow)" />;
    }
    switch (expression) {
      case "happy":
      case "excited":
        return (
          <path
            d={`M ${mx - 28} ${my - 6} Q ${mx} ${my + (expression === "excited" ? 26 : 18)} ${mx + 28} ${my - 6}`}
            stroke={glowColor}
            strokeWidth={8}
            strokeLinecap="round"
            fill={expression === "excited" ? `${glowColor}55` : "none"}
            filter="url(#robotGlow)"
          />
        );
      case "surprised":
        return <ellipse cx={mx} cy={my + 2} rx={13} ry={16} fill={glowColor} filter="url(#robotGlow)" />;
      case "thinking":
        return <path d={`M ${mx - 18} ${my + 4} L ${mx + 18} ${my - 4}`} stroke={glowColor} strokeWidth={8} strokeLinecap="round" />;
      default:
        return <path d={`M ${mx - 22} ${my} Q ${mx} ${my + 12} ${mx + 22} ${my}`} stroke={glowColor} strokeWidth={8} strokeLinecap="round" fill="none" />;
    }
  };

  return (
    <svg
      viewBox="0 0 400 540"
      width={size}
      height={(size * 540) / 400}
      style={{ overflow: "visible", ...style }}
    >
      <defs>
        <linearGradient id="robotShell" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F4F2FF" />
          <stop offset="100%" stopColor="#B7B1F2" />
        </linearGradient>
        <linearGradient id="robotBody" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E9E6FF" />
          <stop offset="100%" stopColor="#9C93EC" />
        </linearGradient>
        <linearGradient id="robotAccent" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={colors.purple} />
          <stop offset="100%" stopColor={colors.blue} />
        </linearGradient>
        <radialGradient id="robotThruster" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={glowColor} stopOpacity={0.9} />
          <stop offset="100%" stopColor={glowColor} stopOpacity={0} />
        </radialGradient>
        <filter id="robotGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* hover glow on the floor */}
      <ellipse cx={200} cy={520} rx={120 - hover * 2} ry={18} fill={glowColor} opacity={0.18 + hover * 0.004} />

      <g transform={`translate(0 ${hover}) rotate(${tilt} 200 300)`}>
        {/* thruster flame */}
        <ellipse cx={200} cy={470} rx={46} ry={34 + Math.sin(frame / 2) * 6} fill="url(#robotThruster)" />

        {/* arms (behind body) */}
        <g transform={`rotate(${leftArm} 118 318)`}>
          <rect x={52} y={306} width={74} height={26} rx={13} fill="url(#robotAccent)" />
          <circle cx={50} cy={319} r={22} fill="url(#robotShell)" stroke={colors.violet} strokeWidth={4} />
        </g>
        <g transform={`rotate(${waveAngle} 282 318)`}>
          <rect x={274} y={306} width={74} height={26} rx={13} fill="url(#robotAccent)" />
          <circle cx={350} cy={319} r={22} fill="url(#robotShell)" stroke={colors.violet} strokeWidth={4} />
        </g>

        {/* body */}
        <rect x={112} y={286} width={176} height={176} rx={58} fill="url(#robotBody)" stroke="#fff" strokeOpacity={0.6} strokeWidth={3} />
        <circle cx={200} cy={364} r={36} fill={colors.navy} stroke={colors.violet} strokeWidth={4} />
        <circle cx={200} cy={364} r={20} fill={glowColor} opacity={chestPulse} filter="url(#robotGlow)" />
        <rect x={168} y={418} width={64} height={10} rx={5} fill={colors.purple} opacity={0.5} />

        {/* neck */}
        <rect x={176} y={262} width={48} height={32} rx={10} fill="#8F86E6" />

        {/* antenna */}
        <line x1={200} y1={76} x2={200} y2={34} stroke="#C9C4F7" strokeWidth={8} strokeLinecap="round" />
        <circle cx={200} cy={26} r={14} fill={glowColor} opacity={antennaPulse} filter="url(#robotGlow)" />

        {/* ears */}
        <rect x={42} y={140} width={34} height={70} rx={17} fill="url(#robotAccent)" />
        <rect x={324} y={140} width={34} height={70} rx={17} fill="url(#robotAccent)" />

        {/* head */}
        <rect x={64} y={70} width={272} height={206} rx={78} fill="url(#robotShell)" stroke="#fff" strokeOpacity={0.7} strokeWidth={3} />
        <rect x={94} y={104} width={212} height={142} rx={58} fill={colors.bg} stroke={colors.purple} strokeWidth={4} />
        <rect x={110} y={114} width={90} height={16} rx={8} fill="#fff" opacity={0.08} />

        {eye(EYE_L.x, EYE_L.y, "l")}
        {eye(EYE_R.x, EYE_R.y, "r")}
        {mouth()}

        {(expression === "happy" || expression === "excited") && (
          <>
            <ellipse cx={122} cy={214} rx={14} ry={8} fill={colors.pink} opacity={0.6} />
            <ellipse cx={278} cy={214} rx={14} ry={8} fill={colors.pink} opacity={0.6} />
          </>
        )}
      </g>
    </svg>
  );
};
