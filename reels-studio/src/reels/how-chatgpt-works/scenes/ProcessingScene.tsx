import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { evolvePath } from "@remotion/paths";
import { SPRINGS, progress, springIn } from "../../../animations";
import { Background, Camera, NeuralNetwork, StepBadge, TokenChip } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { TOKENS } from "../data";

const ATTN_START = 118;
const CHIP_Y = 1210;
const chipX = (i: number) => 115 + i * 170;
/** How strongly " blue" (index 4) attends to each token. */
const WEIGHTS = [0.25, 0.15, 0.2, 1, 0, 0.35];

/** Scene 4: numbers flow through the network; attention links the tokens. */
export const ProcessingScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const wave = Math.max(0, ((frame - 14) / 15) % 6.2);
  const netIn = springIn(frame, fps, 6, SPRINGS.gentle);
  const chips = springIn(frame, fps, ATTN_START - 16, SPRINGS.pop);

  return (
    <AbsoluteFill>
      <Background hueA={colors.blue} hueB={colors.purple} />
      <Camera
        keys={[
          { frame: 0, scale: 1.16, y: 160 },
          { frame: 100, scale: 1.16, y: 160 },
          { frame: 132, scale: 1, y: 0 },
          { frame: 225, scale: 1.03, y: 0 },
        ]}
      >
        <StepBadge step={2} label="Processing" accent={colors.violet} />

        {/* input numbers entering on the left */}
        {TOKENS.map((t, i) => {
          const p = ((frame - i * 7) % 45) / 45;
          return (
            <div
              key={t.id}
              style={{
                position: "absolute",
                left: interpolate(p, [0, 1], [-10, 70]),
                top: 470 + i * 78,
                opacity: interpolate(p, [0, 0.2, 0.6, 0.85], [0, 1, 1, 0], { extrapolateRight: "clamp" }) * netIn,
                fontFamily: fonts.mono,
                fontWeight: 700,
                fontSize: 26,
                color: t.color,
                textShadow: `0 0 10px ${t.color}`,
              }}
            >
              {t.id}
            </div>
          );
        })}

        <div style={{ position: "absolute", left: 90, top: 420, opacity: netIn, transform: `scale(${interpolate(netIn, [0, 1], [0.8, 1])})` }}>
          <NeuralNetwork width={900} height={560} wave={wave} />
        </div>

        <div
          style={{
            position: "absolute",
            top: 1000,
            left: 0,
            right: 0,
            textAlign: "center",
            fontFamily: fonts.mono,
            fontSize: 30,
            fontWeight: 600,
            color: colors.muted,
            opacity: progress(frame, 40, 60),
          }}
        >
          dozens of layers · billions of parameters
        </div>

        {/* attention arcs from " blue" to the other tokens */}
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
          {WEIGHTS.map((w, i) => {
            if (i === 4 || w === 0) return null;
            const x1 = chipX(4);
            const x2 = chipX(i);
            const lift = 60 + Math.abs(x1 - x2) * 0.32;
            const d = `M ${x1} ${CHIP_Y - 50} Q ${(x1 + x2) / 2} ${CHIP_Y - 50 - lift} ${x2} ${CHIP_Y - 50}`;
            const p = progress(frame, ATTN_START + i * 4, ATTN_START + 26 + i * 4);
            const { strokeDasharray, strokeDashoffset } = evolvePath(Math.max(0.001, p), d);
            const color = w === 1 ? colors.cyan : colors.violet;
            return (
              <path
                key={i}
                d={d}
                fill="none"
                stroke={color}
                strokeWidth={4 + w * 12}
                strokeOpacity={0.35 + w * 0.6}
                strokeLinecap="round"
                strokeDasharray={strokeDasharray}
                strokeDashoffset={strokeDashoffset}
                style={{ filter: `drop-shadow(0 0 ${8 + w * 14}px ${color})` }}
              />
            );
          })}
        </svg>

        {TOKENS.map((t, i) => (
          <div
            key={t.id}
            style={{
              position: "absolute",
              left: chipX(i),
              top: CHIP_Y,
              transform: `translate(-50%, -50%) scale(${chips * (i === 4 ? 1.08 + Math.sin(frame / 6) * 0.04 : 1)})`,
              opacity: i === 4 || frame < ATTN_START ? 1 : 0.55 + WEIGHTS[i] * 0.45,
            }}
          >
            <TokenChip text={t.text.trim()} color={t.color} fontSize={34} glow={i === 4 ? 1.6 : 0.6} />
          </div>
        ))}

        <div
          style={{
            position: "absolute",
            top: 1300,
            left: 0,
            right: 0,
            textAlign: "center",
            fontFamily: fonts.sans,
            fontWeight: 800,
            fontSize: 44,
            color: colors.cyan,
            opacity: progress(frame, ATTN_START + 30, ATTN_START + 45),
            textShadow: `0 0 20px ${colors.cyan}88`,
          }}
        >
          “blue” pays attention to “sky”
        </div>
      </Camera>
    </AbsoluteFill>
  );
};
