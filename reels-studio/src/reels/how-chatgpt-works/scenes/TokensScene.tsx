import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SPRINGS, clamp, progress, springIn } from "../../../animations";
import { Background, Camera, GlassPanel, Robot, StepBadge, TokenChip } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { QUESTION, TOKENS } from "../data";

const SLICE_START = 38;
const SLICE_END = 64;
const SPLIT_START = 46;
const IDS_START = 92;
const VECTOR_START = 140;

/** Positions of the token chips after the split: two rows of three. */
const slot = (i: number) => ({ x: [215, 540, 865][i % 3], y: i < 3 ? 830 : 1060 });

/** Scene 3: the sentence is sliced into coloured tokens, each gets a number. */
export const TokensScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sentenceIn = springIn(frame, fps, 10, SPRINGS.gentle);
  const slice = progress(frame, SLICE_START, SLICE_END);
  const sentenceOut = progress(frame, SPLIT_START - 2, SPLIT_START + 6);

  return (
    <AbsoluteFill>
      <Background hueA={colors.purple} hueB={colors.cyan} />
      <Camera keys={[{ frame: 0, scale: 1 }, { frame: 210, scale: 1.06, y: -20 }]}>
        <StepBadge step={1} label="Tokenization" accent={colors.cyan} />

        {/* the whole sentence, before the split */}
        <GlassPanel
          accent={colors.violet}
          style={{
            left: 90,
            right: 90,
            top: 480,
            height: 180,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: sentenceIn * (1 - sentenceOut),
            transform: `scale(${interpolate(sentenceIn, [0, 1], [0.9, 1])})`,
          }}
        >
          <div style={{ fontFamily: fonts.sans, fontWeight: 800, fontSize: 76, color: colors.text, opacity: 1 - sentenceOut }}>{QUESTION}</div>
          {/* laser that slices the sentence */}
          {slice > 0 && slice < 1 ? (
            <div
              style={{
                position: "absolute",
                top: -40,
                bottom: -40,
                left: `${slice * 100}%`,
                width: 8,
                borderRadius: 4,
                background: colors.cyan,
                boxShadow: `0 0 30px ${colors.cyan}, 0 0 80px ${colors.cyan}`,
              }}
            />
          ) : null}
        </GlassPanel>

        {TOKENS.map((token, i) => {
          const s = springIn(frame, fps, SPLIT_START + i * 5, SPRINGS.pop);
          const target = slot(i);
          const startX = 210 + i * 130;
          const x = interpolate(s, [0, 1], [startX, target.x]);
          const y = interpolate(s, [0, 1], [570, target.y]);
          const idReveal = springIn(frame, fps, IDS_START + i * 6, SPRINGS.pop);
          const toVector = progress(frame, VECTOR_START + i * 3, VECTOR_START + 22 + i * 3);
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: x,
                top: y,
                transform: `translate(-50%, -50%) scale(${interpolate(s, [0, 1], [0.4, 1]) * interpolate(toVector, [0, 1], [1, 0.92])}) rotate(${interpolate(s, [0, 1], [i % 2 ? 20 : -20, 0])}deg)`,
                opacity: s > 0.01 ? 1 : 0,
              }}
            >
              <TokenChip text={token.text} id={token.id} color={token.color} idReveal={idReveal} glow={1 + Math.sin((frame + i * 10) / 8) * 0.3} />
            </div>
          );
        })}

        {/* the list of numbers the model actually receives */}
        <div
          style={{
            position: "absolute",
            left: 60,
            right: 60,
            top: 1250,
            textAlign: "center",
            fontFamily: fonts.mono,
            fontWeight: 700,
            fontSize: 40,
            color: colors.text,
            opacity: progress(frame, VECTOR_START + 6, VECTOR_START + 20),
            transform: `translateY(${interpolate(frame, [VECTOR_START + 6, VECTOR_START + 24], [30, 0], clamp)}px)`,
          }}
        >
          <span style={{ color: colors.muted }}>[</span>
          {TOKENS.map((t, i) => (
            <span key={i} style={{ color: t.color, opacity: progress(frame, VECTOR_START + 8 + i * 4, VECTOR_START + 14 + i * 4) }}>
              {t.id}
              {i < TOKENS.length - 1 ? <span style={{ color: colors.muted }}>, </span> : null}
            </span>
          ))}
          <span style={{ color: colors.muted }}>]</span>
        </div>
      </Camera>

      <div
        style={{
          position: "absolute",
          left: 540 - 100,
          top: 450,
          opacity: progress(frame, 58, 72),
          transform: `translateY(${interpolate(progress(frame, 58, 78), [0, 1], [-60, 0])}px)`,
        }}
      >
        <Robot size={200} expression={frame > IDS_START ? "happy" : "surprised"} lookY={0.9} />
      </div>
    </AbsoluteFill>
  );
};
