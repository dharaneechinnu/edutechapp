import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SPRINGS, progress, springIn, typed } from "../../../animations";
import { AnimatedArrow, Background, Camera, ChatBubble, Particles, Phone, Robot } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { ANSWER, QUESTION } from "../data";

const SUMMARY_AT = 78;
const STEPS = [
  { n: 1, title: "Tokenize", sub: "text → numbers", color: colors.cyan },
  { n: 2, title: "Predict", sub: "likeliest next", color: colors.pink },
  { n: 3, title: "Repeat", sub: "token by token", color: colors.green },
];
const cardX = (i: number) => 70 + i * 330;

/** Scene 7: the finished answer, then a three-step recap with a celebrating robot. */
export const AnswerScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const phoneOut = progress(frame, SUMMARY_AT - 10, SUMMARY_AT + 10);
  const robotIn = springIn(frame, fps, SUMMARY_AT - 2, SPRINGS.bouncy);

  return (
    <AbsoluteFill>
      <Background hueA={colors.purple} hueB={colors.blue} />
      {frame > SUMMARY_AT ? <Particles count={30} seed={9} rise={3} palette={[colors.amber, colors.pink, colors.cyan]} /> : null}

      <Camera keys={[{ frame: 0, scale: 1.08, y: 60 }, { frame: 60, scale: 1, y: 0 }]}>
        {phoneOut < 1 ? (
          <div
            style={{
              position: "absolute",
              left: 230,
              top: 330,
              opacity: 1 - phoneOut,
              transform: `scale(${interpolate(phoneOut, [0, 1], [1, 0.7])}) translateY(${interpolate(phoneOut, [0, 1], [0, -200])}px)`,
            }}
          >
            <Phone width={620} height={960} style={{ position: "relative" }}>
              <ChatBubble from="user" top={170} fontSize={36}>
                {QUESTION}
              </ChatBubble>
              <ChatBubble from="ai" delay={12} top={300} fontSize={38}>
                {typed(ANSWER, frame, 16, 55, fps)}
              </ChatBubble>
            </Phone>
          </div>
        ) : null}

        {frame >= SUMMARY_AT - 2 ? (
          <>
            <div style={{ position: "absolute", left: 540 - 170, top: 300, transform: `scale(${robotIn})`, transformOrigin: "50% 100%" }}>
              <Robot size={340} expression="excited" armsUp={progress(frame, SUMMARY_AT + 10, SUMMARY_AT + 24)} talking={frame < 165 && frame % 60 < 45} />
            </div>

            {STEPS.map((step, i) => {
              const s = springIn(frame, fps, SUMMARY_AT + 14 + i * 7, SPRINGS.pop);
              return (
                <div
                  key={step.n}
                  style={{
                    position: "absolute",
                    left: cardX(i),
                    top: 820,
                    width: 280,
                    height: 280,
                    borderRadius: 36,
                    background: `linear-gradient(160deg, ${step.color}33, ${colors.navy}EE)`,
                    border: `3px solid ${step.color}`,
                    boxShadow: `0 0 40px ${step.color}55`,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 10,
                    transform: `scale(${s}) translateY(${interpolate(s, [0, 1], [80, 0])}px)`,
                    opacity: Math.min(1, s * 1.5),
                  }}
                >
                  <div
                    style={{
                      width: 78,
                      height: 78,
                      borderRadius: 39,
                      background: step.color,
                      color: colors.bg,
                      fontFamily: fonts.sans,
                      fontWeight: 900,
                      fontSize: 44,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {step.n}
                  </div>
                  <div style={{ fontFamily: fonts.sans, fontWeight: 900, fontSize: 46, color: colors.text }}>{step.title}</div>
                  <div style={{ fontFamily: fonts.mono, fontWeight: 600, fontSize: 24, color: colors.muted }}>{step.sub}</div>
                </div>
              );
            })}

            <AnimatedArrow path="M 975 1130 C 960 1240, 140 1240, 125 1130" progress={progress(frame, SUMMARY_AT + 40, SUMMARY_AT + 64)} color={colors.green} width={6} flowing />

            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: 1270,
                display: "flex",
                justifyContent: "center",
                opacity: progress(frame, SUMMARY_AT + 56, SUMMARY_AT + 70),
              }}
            >
              <div
                style={{
                  padding: "16px 40px",
                  borderRadius: 999,
                  background: `linear-gradient(90deg, ${colors.purple}, ${colors.blue})`,
                  fontFamily: fonts.sans,
                  fontWeight: 800,
                  fontSize: 38,
                  color: colors.text,
                  boxShadow: `0 0 ${30 + Math.sin(frame / 5) * 14}px ${colors.purple}`,
                  transform: `scale(${1 + Math.sin(frame / 6) * 0.025})`,
                }}
              >
                Follow for more tech in 45s
              </div>
            </div>
          </>
        ) : null}
      </Camera>
    </AbsoluteFill>
  );
};
