import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SPRINGS, caretOn, progress, springIn } from "../../../animations";
import { AIBrain, Background, Camera, GlassPanel, ProbabilityBars, StepBadge } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { CANDIDATES, QUESTION } from "../data";

const BARS_START = 38;
const PICK_AT = 118;
const LAND_AT = 128;

/** Scene 5: the model scores every possible next token and picks the likeliest. */
export const PredictScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brainIn = springIn(frame, fps, 4, SPRINGS.bouncy);
  const intensity = interpolate(frame, [0, PICK_AT, PICK_AT + 20], [0.5, 1, 0.6], { extrapolateRight: "clamp" });
  const landed = springIn(frame, fps, LAND_AT, SPRINGS.bouncy);
  // Winner flies from its bar up into the empty slot.
  const fly = progress(frame, PICK_AT + 2, LAND_AT + 4);

  return (
    <AbsoluteFill>
      <Background hueA={colors.purple} hueB={colors.pink} />
      <Camera keys={[{ frame: 0, scale: 1.05 }, { frame: 110, scale: 1 }, { frame: 135, scale: 1.04 }, { frame: 210, scale: 1.02 }]}>
        <StepBadge step={3} label="Predict next token" accent={colors.pink} />

        <div style={{ position: "absolute", left: 540 - 190, top: 360, transform: `scale(${brainIn})` }}>
          <AIBrain size={380} intensity={intensity} label="LLM" />
        </div>

        <GlassPanel
          accent={colors.violet}
          style={{
            left: 70,
            right: 70,
            top: 790,
            height: 120,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 20,
            fontFamily: fonts.sans,
            fontWeight: 700,
            fontSize: 44,
            color: colors.muted,
            opacity: progress(frame, 16, 30),
          }}
        >
          <span>{QUESTION}</span>
          <span style={{ color: colors.text }}>→</span>
          <span
            style={{
              minWidth: 220,
              padding: "6px 18px",
              borderRadius: 16,
              textAlign: "center",
              border: `3px dashed ${landed > 0.1 ? colors.cyan : colors.violet}`,
              background: landed > 0.1 ? `${colors.cyan}33` : "transparent",
              color: colors.cyan,
              fontFamily: fonts.mono,
              fontWeight: 800,
              transform: `scale(${1 + Math.sin(landed * Math.PI) * 0.15})`,
              boxShadow: landed > 0.1 ? `0 0 ${30 * landed}px ${colors.cyan}` : "none",
            }}
          >
            {landed > 0.1 ? "Sunlight" : caretOn(frame, fps) ? "?" : " "}
          </span>
        </GlassPanel>

        <ProbabilityBars candidates={CANDIDATES} delay={BARS_START} pickAt={PICK_AT} style={{ left: 60, top: 990 }} width={960} />

        {/* the winning token flying to the slot */}
        {fly > 0 && fly < 1 ? (
          <div
            style={{
              position: "absolute",
              left: interpolate(fly, [0, 1], [180, 800]),
              top: interpolate(fly, [0, 1], [1020, 850]) - Math.sin(fly * Math.PI) * 120,
              transform: `translate(-50%, -50%) scale(${1 + Math.sin(fly * Math.PI) * 0.3})`,
              padding: "10px 22px",
              borderRadius: 16,
              background: colors.cyan,
              color: colors.bg,
              fontFamily: fonts.mono,
              fontWeight: 800,
              fontSize: 40,
              boxShadow: `0 0 40px ${colors.cyan}`,
            }}
          >
            Sunlight
          </div>
        ) : null}
      </Camera>
    </AbsoluteFill>
  );
};
