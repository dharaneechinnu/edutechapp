import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { float } from "../animations";
import { useReelTheme } from "../config/reelTheme";
import { colors } from "../config/theme";

export type DevExpression = "neutral" | "frustrated" | "confused" | "shocked" | "happy" | "excited" | "thinking";
export type DevPose = "none" | "facepalm" | "thumbsUp";

type Props = {
  /** Rendered width in px; height follows the 400:500 artwork. */
  size?: number;
  expression?: DevExpression;
  talking?: boolean;
  pose?: DevPose;
  /** Laptop in front of him, lighting his face. */
  laptop?: boolean;
  /** Where he looks, -1..1. */
  lookX?: number;
  lookY?: number;
  style?: React.CSSProperties;
};

const SKIN = "#B97A56";
const SKIN_SHADE = "#9A603F";
const HAIR = "#191427";
const INK = "#1D1B33";

/**
 * "Arjun", a developer: a flat 2D bust with glasses, hoodie and laptop.
 * Eyebrows, eyes, mouth and little comic marks (sweat, anger, sparkles)
 * carry his emotions; his mouth and head move while he talks.
 */
export const Developer: React.FC<Props> = ({
  size = 440,
  expression = "neutral",
  talking = false,
  pose = "none",
  laptop = true,
  lookX = 0,
  lookY = 0,
  style,
}) => {
  const frame = useCurrentFrame();
  const theme = useReelTheme();
  const look = theme.arjun;
  const hoodieId = `devHoodie-${theme.id}`;
  const open = talking ? 0.2 + 0.8 * Math.abs(Math.sin(frame / 2.4) * Math.cos(frame / 4.7)) : 0;
  const bob = talking ? Math.sin(frame / 3.2) * 3 : float(frame, 3, 80);
  const tilt = expression === "confused" ? -7 : expression === "thinking" ? 5 : talking ? Math.sin(frame / 9) * 2 : 0;
  const blinkPhase = (frame + 37) % 96;
  const blink = expression === "shocked" ? 1 : interpolate(blinkPhase, [0, 3, 6], [1, 0.08, 1], { extrapolateRight: "clamp" });
  const lx = lookX * 7;
  const ly = lookY * 6;

  // Eyebrows: [inner y offset, outer y offset] (negative = up).
  const brows: Record<DevExpression, [number, number]> = {
    neutral: [0, 0],
    frustrated: [10, -6],
    confused: [-10, 4],
    shocked: [-22, -18],
    happy: [-8, -6],
    excited: [-16, -12],
    thinking: [-4, 6],
  };
  const [inner, outer] = brows[expression];
  const browLift = talking ? -Math.abs(Math.sin(frame / 7)) * 4 : 0;

  const eye = (cx: number) => {
    const x = cx + lx;
    const y = 190 + ly;
    if (expression === "happy" || expression === "excited") {
      return <path d={`M ${cx - 16} ${196} Q ${cx} ${176} ${cx + 16} ${196}`} stroke={INK} strokeWidth={7} strokeLinecap="round" fill="none" />;
    }
    const big = expression === "shocked";
    return (
      <g transform={`translate(${cx} 190) scale(1 ${blink}) translate(${-cx} -190)`}>
        <ellipse cx={cx} cy={190} rx={big ? 22 : 17} ry={big ? 25 : 19} fill="#fff" />
        <circle cx={x} cy={y} r={big ? 6 : 9} fill={INK} />
        <circle cx={x + 3} cy={y - 4} r={3} fill="#fff" />
        {expression === "frustrated" ? <rect x={cx - 20} y={168} width={40} height={16} fill={SKIN} /> : null}
      </g>
    );
  };

  const mouth = () => {
    const y = 268;
    if (talking) {
      return (
        <g>
          <ellipse cx={200} cy={y} rx={24 - open * 4} ry={4 + open * 15} fill="#5A1A2C" />
          <ellipse cx={200} cy={y + open * 8} rx={12} ry={open * 6} fill="#E0637A" />
        </g>
      );
    }
    switch (expression) {
      case "happy":
        return <path d={`M 172 ${y - 6} Q 200 ${y + 22} 228 ${y - 6} Z`} fill="#5A1A2C" stroke="#fff" strokeWidth={0} />;
      case "excited":
        return (
          <g>
            <path d={`M 166 ${y - 10} Q 200 ${y + 34} 234 ${y - 10} Z`} fill="#5A1A2C" />
            <path d={`M 172 ${y - 9} L 228 ${y - 9} L 226 ${y - 1} L 174 ${y - 1} Z`} fill="#fff" />
          </g>
        );
      case "shocked":
        return <ellipse cx={200} cy={y + 4} rx={16} ry={22} fill="#5A1A2C" />;
      case "frustrated":
        return <path d={`M 174 ${y + 6} Q 187 ${y - 4} 200 ${y + 4} Q 213 ${y + 12} 226 ${y + 2}`} stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />;
      case "confused":
        return <path d={`M 178 ${y + 6} L 224 ${y - 4}`} stroke={INK} strokeWidth={6} strokeLinecap="round" />;
      case "thinking":
        return <path d={`M 196 ${y} Q 212 ${y - 6} 226 ${y + 2}`} stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />;
      default:
        return <path d={`M 180 ${y} Q 200 ${y + 10} 220 ${y}`} stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />;
    }
  };

  const pulse = 1 + Math.sin(frame / 3) * 0.12;
  const sweatY = ((frame * 1.6) % 60) - 10;

  return (
    <svg viewBox="0 0 400 500" width={size} height={size * 1.25} style={{ overflow: "visible", ...style }}>
      <defs>
        <linearGradient id={hoodieId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={look.hoodie[0]} />
          <stop offset="100%" stopColor={look.hoodie[1]} />
        </linearGradient>
        <linearGradient id={`devScreenLight-${theme.id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor={theme.floorColor} stopOpacity={0.16} />
          <stop offset="60%" stopColor={theme.floorColor} stopOpacity={0} />
        </linearGradient>
        <linearGradient id="devLaptop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3A4170" />
          <stop offset="100%" stopColor="#1B2048" />
        </linearGradient>
      </defs>

      <g transform={`translate(0 ${bob}) rotate(${tilt} 200 300)`}>
        {/* body */}
        <path d="M 30 520 C 40 390, 110 335, 200 335 C 290 335, 360 390, 370 520 Z" fill={`url(#${hoodieId})`} />
        <path d="M 128 348 C 150 395, 250 395, 272 348" stroke={look.trim} strokeWidth={10} fill="none" />
        <line x1={178} y1={385} x2={172} y2={440} stroke="#E8E6FF" strokeWidth={5} strokeLinecap="round" />
        <line x1={222} y1={385} x2={228} y2={440} stroke="#E8E6FF" strokeWidth={5} strokeLinecap="round" />
        <rect x={172} y={262} width={56} height={84} rx={20} fill={SKIN_SHADE} />

        {/* head */}
        <ellipse cx={94} cy={205} rx={18} ry={27} fill={SKIN_SHADE} />
        <ellipse cx={306} cy={205} rx={18} ry={27} fill={SKIN_SHADE} />
        <ellipse cx={200} cy={188} rx={108} ry={124} fill={SKIN} />
        {laptop ? <ellipse cx={200} cy={188} rx={108} ry={124} fill={`url(#devScreenLight-${theme.id})`} /> : null}
        <path
          d="M 92 178 C 82 82, 150 42, 218 50 C 296 58, 328 112, 310 182 C 300 140, 268 112, 232 122 C 206 98, 150 104, 124 140 C 108 150, 98 166, 92 178 Z"
          fill={HAIR}
        />
        <path d="M 150 70 C 190 40, 260 50, 280 90 C 240 70, 200 74, 172 96 Z" fill="#2B2247" />

        {/* eyebrows */}
        <path
          d={`M 128 ${152 + outer + browLift} Q 152 ${140 + (outer + inner) / 2 + browLift} ${180} ${150 + inner + browLift}`}
          stroke={HAIR}
          strokeWidth={9}
          strokeLinecap="round"
          fill="none"
        />
        <path
          d={`M 220 ${150 + inner + browLift} Q 248 ${140 + (outer + inner) / 2 + browLift} ${272} ${152 + outer + browLift}`}
          stroke={HAIR}
          strokeWidth={9}
          strokeLinecap="round"
          fill="none"
        />

        {eye(154)}
        {eye(246)}

        {/* glasses */}
        <rect x={116} y={160} width={76} height={60} rx={24} fill="#ffffff10" stroke={look.frames} strokeWidth={6} />
        <rect x={208} y={160} width={76} height={60} rx={24} fill="#ffffff10" stroke={look.frames} strokeWidth={6} />
        <path d="M 192 186 Q 200 178 208 186" stroke={look.frames} strokeWidth={6} fill="none" />
        <line x1={116} y1={180} x2={96} y2={174} stroke={look.frames} strokeWidth={6} />
        <line x1={284} y1={180} x2={304} y2={174} stroke={look.frames} strokeWidth={6} />
        {laptop ? (
          <>
            <rect x={124} y={194} width={60} height={10} rx={5} fill={theme.floorColor} opacity={0.25} />
            <rect x={216} y={194} width={60} height={10} rx={5} fill={theme.floorColor} opacity={0.25} />
          </>
        ) : null}

        <path d="M 200 206 Q 190 234 204 238" stroke={SKIN_SHADE} strokeWidth={6} fill="none" strokeLinecap="round" />
        {mouth()}
        {expression === "happy" || expression === "excited" ? (
          <>
            <ellipse cx={128} cy={240} rx={16} ry={9} fill="#E0637A" opacity={0.45} />
            <ellipse cx={272} cy={240} rx={16} ry={9} fill="#E0637A" opacity={0.45} />
          </>
        ) : null}

        {/* hands */}
        {pose === "facepalm" ? (
          <g transform="rotate(-18 200 150)">
            <rect x={120} y={92} width={150} height={86} rx={40} fill={SKIN} stroke={SKIN_SHADE} strokeWidth={4} />
            {[0, 1, 2].map((i) => (
              <line key={i} x1={150 + i * 36} y1={100} x2={150 + i * 36} y2={140} stroke={SKIN_SHADE} strokeWidth={4} strokeLinecap="round" />
            ))}
            <path d="M 260 170 L 300 330" stroke={`url(#${hoodieId})`} strokeWidth={60} strokeLinecap="round" />
          </g>
        ) : null}
      </g>

      {laptop ? (
        <g>
          <path d="M 70 400 L 330 400 L 350 520 L 50 520 Z" fill="url(#devLaptop)" stroke="#5966A8" strokeWidth={4} />
          <circle cx={200} cy={460} r={18} fill={theme.floorColor} opacity={0.85} />
          <circle cx={200} cy={460} r={30} fill={theme.floorColor} opacity={0.18} />
        </g>
      ) : null}

      {pose === "thumbsUp" ? (
        <g transform={`translate(${330} ${330 + Math.sin(frame / 5) * 6}) rotate(-8)`}>
          <path d="M 40 150 L 10 40" stroke={`url(#${hoodieId})`} strokeWidth={56} strokeLinecap="round" />
          <rect x={-22} y={-24} width={66} height={58} rx={18} fill={SKIN} stroke={SKIN_SHADE} strokeWidth={4} />
          <rect x={-14} y={-70} width={24} height={56} rx={12} fill={SKIN} stroke={SKIN_SHADE} strokeWidth={4} />
        </g>
      ) : null}

      {/* comic marks */}
      {expression === "frustrated" ? (
        <g>
          <g transform={`translate(312 70) scale(${pulse})`}>
            {[0, 90, 180, 270].map((r) => (
              <path key={r} d="M 6 -18 Q 4 -6 18 -6" stroke={colors.red} strokeWidth={7} fill="none" strokeLinecap="round" transform={`rotate(${r})`} />
            ))}
          </g>
          <path
            d={`M 92 ${118 + sweatY} q -12 20 0 26 q 12 -6 0 -26 Z`}
            fill={colors.sky}
            opacity={interpolate(sweatY, [-10, 30, 50], [0, 1, 0])}
          />
        </g>
      ) : null}
      {expression === "confused" || expression === "thinking" ? (
        <text x={318} y={92 + float(frame, 6, 40)} fontFamily="Inter, sans-serif" fontWeight={900} fontSize={72} fill={colors.amber}>
          ?
        </text>
      ) : null}
      {expression === "shocked" ? (
        <g stroke={colors.amber} strokeWidth={8} strokeLinecap="round">
          <line x1={60} y1={70} x2={30} y2={40} />
          <line x1={200} y1={30} x2={200} y2={-10} />
          <line x1={340} y1={70} x2={370} y2={40} />
        </g>
      ) : null}
      {expression === "excited" ? (
        <g fill={colors.amber}>
          {[
            [60, 60],
            [350, 90],
            [330, 10],
          ].map(([x, y], i) => (
            <path
              key={i}
              d="M 0 -18 L 5 -5 L 18 0 L 5 5 L 0 18 L -5 5 L -18 0 L -5 -5 Z"
              transform={`translate(${x} ${y}) scale(${0.7 + 0.4 * Math.abs(Math.sin((frame + i * 9) / 6))})`}
            />
          ))}
        </g>
      ) : null}
    </svg>
  );
};
