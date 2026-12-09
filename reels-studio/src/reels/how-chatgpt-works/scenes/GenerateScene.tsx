import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SPRINGS, clamp, progress, springIn } from "../../../animations";
import { AIBrain, AnimatedArrow, Background, CodeEditor, DataPacket, GlassPanel, StepBadge } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { ANSWER_TOKENS, LOOP_CODE } from "../data";

const FIRST_TOKEN = 50;
const EVERY = 10;
const DOWN_PATH = "M 540 960 L 540 1060";
const LOOP_PATH = "M 990 1180 C 1060 1000, 1000 830, 720 830";

/** Scene 6: the loop — predict, append, repeat — while the answer streams out. */
export const GenerateScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const count = Math.max(0, Math.min(ANSWER_TOKENS.length, Math.floor((frame - FIRST_TOKEN) / EVERY) + 1));
  const cycle = ((frame - FIRST_TOKEN + EVERY) % EVERY) / EVERY;
  const editorIn = springIn(frame, fps, 4, SPRINGS.gentle);
  const brainIn = springIn(frame, fps, 16, SPRINGS.bouncy);
  const activeLine = frame < FIRST_TOKEN ? undefined : Math.floor((frame - FIRST_TOKEN) / (EVERY / 2)) % 2 === 0 ? 3 : 4;
  const generating = frame >= FIRST_TOKEN && count < ANSWER_TOKENS.length;

  return (
    <AbsoluteFill>
      <Background hueA={colors.cyan} hueB={colors.purple} />
      <StepBadge step={4} label="Repeat" accent={colors.green} />

      <div style={{ opacity: editorIn, transform: `translateY(${interpolate(editorIn, [0, 1], [-40, 0])}px)` }}>
        <CodeEditor code={LOOP_CODE} filename="generate.py" delay={6} charsPerSecond={70} width={940} fontSize={32} activeLine={activeLine} style={{ left: 70, top: 360 }} />
      </div>

      <div style={{ position: "absolute", left: 540 - 140, top: 700, transform: `scale(${brainIn})` }}>
        <AIBrain size={280} intensity={generating ? 0.9 : 0.4} label="LLM" />
      </div>

      {generating ? <DataPacket path={DOWN_PATH} t={cycle} label={ANSWER_TOKENS[Math.min(count, ANSWER_TOKENS.length - 1)].trim() || ","} color={colors.green} trail={3} /> : null}

      <AnimatedArrow path={LOOP_PATH} progress={progress(frame, 40, 70)} color={colors.green} width={7} flowing />
      <div
        style={{
          position: "absolute",
          left: 730,
          top: 1000,
          fontFamily: fonts.mono,
          fontWeight: 700,
          fontSize: 26,
          color: colors.green,
          opacity: progress(frame, 60, 75),
                  }}
      >
        feed back in
      </div>

      <GlassPanel accent={colors.green} style={{ left: 70, right: 110, top: 1080, height: 250, padding: "28px 34px" }}>
        <div style={{ fontFamily: fonts.mono, fontSize: 24, color: colors.muted, marginBottom: 12 }}>
          answer · {count} token{count === 1 ? "" : "s"}
        </div>
        <div style={{ fontFamily: fonts.sans, fontWeight: 700, fontSize: 42, lineHeight: 1.3, color: colors.text }}>
          {ANSWER_TOKENS.slice(0, count).map((tok, i) => {
            const born = FIRST_TOKEN + i * EVERY;
            const fresh = interpolate(frame, [born, born + 14], [1, 0], clamp);
            return (
              <span
                key={i}
                style={{
                  whiteSpace: "pre-wrap",
                  color: fresh > 0.05 ? colors.green : colors.text,
                  textShadow: fresh > 0.05 ? `0 0 ${18 * fresh}px ${colors.green}` : "none",
                  background: fresh > 0.05 ? `${colors.green}${Math.round(fresh * 60).toString(16).padStart(2, "0")}` : "transparent",
                  borderRadius: 8,
                }}
              >
                {tok}
              </span>
            );
          })}
          {generating ? <span style={{ color: colors.green }}>▌</span> : null}
        </div>
      </GlassPanel>
    </AbsoluteFill>
  );
};
