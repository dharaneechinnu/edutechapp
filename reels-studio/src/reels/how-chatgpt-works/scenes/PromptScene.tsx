import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SPRINGS, clamp, keyframes, progress, springIn, typed } from "../../../animations";
import { Background, ChatBubble, ChatInputBar, DataPacket, Phone, Robot, SpeechBubble } from "../../../components";
import { colors, fonts } from "../../../config/theme";
import { QUESTION } from "../data";

const TYPE_START = 22;
const SEND_AT = 68;
const PACKET_PATH = "M 330 860 C 420 560, 700 540, 800 760";

/** Scene 2: the user types a question; it travels to the robot, who can only read numbers. */
export const PromptScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const text = frame < SEND_AT ? typed(QUESTION, frame, TYPE_START, 17, fps) : "";
  const press = interpolate(frame, [SEND_AT - 4, SEND_AT, SEND_AT + 6], [0, 1, 0], clamp);

  // Phone moves aside to make room for the robot.
  const aside = progress(frame, 92, 120);
  const phoneX = interpolate(aside, [0, 1], [0, -250]);
  const phoneScale = interpolate(aside, [0, 1], [1, 0.62]);
  const phoneZoom = keyframes(frame, [
    [0, 0.92],
    [40, 1.04],
    [92, 1.04],
  ]);

  const robotIn = springIn(frame, fps, 100, SPRINGS.bouncy);
  const packet = progress(frame, 104, 132);
  const arrived = frame > 132;
  const binary = progress(frame, 150, 200);

  return (
    <AbsoluteFill>
      <Background hueA={colors.blue} hueB={colors.purple} />
      <div
        style={{
          position: "absolute",
          left: 220,
          top: 300,
          transform: `translateX(${phoneX}px) scale(${phoneScale * phoneZoom})`,
          transformOrigin: "50% 40%",
        }}
      >
        <Phone width={640} height={980} style={{ position: "relative" }}>
          {frame >= SEND_AT ? (
            <ChatBubble from="user" delay={SEND_AT} top={190} fontSize={40}>
              {QUESTION}
            </ChatBubble>
          ) : null}
          <ChatInputBar text={text} focused={frame >= TYPE_START - 8 && frame < SEND_AT} sendPress={press} />
        </Phone>
      </div>

      <DataPacket path={PACKET_PATH} t={packet} label="“Why is the sky blue?”" color={colors.cyan} />

      <div
        style={{
          position: "absolute",
          left: 600,
          top: 700,
          transform: `translateX(${interpolate(robotIn, [0, 1], [600, 0])}px) rotate(${interpolate(robotIn, [0, 1], [25, 0])}deg)`,
        }}
      >
        <Robot size={380} expression={arrived ? "surprised" : "neutral"} lookX={arrived ? 0 : -0.8} lookY={arrived ? 0 : -0.3} talking={frame > 136 && frame < 175} />
      </div>

      <SpeechBubble delay={136} tail="bottom-right" width={450} fontSize={42} accent={colors.pink} style={{ left: 520, top: 470 }}>
        Words? I only read <span style={{ color: colors.cyan }}>numbers!</span>
      </SpeechBubble>

      {/* binary rain behind the robot once the problem is stated */}
      <div style={{ position: "absolute", left: 590, top: 1240, width: 420, opacity: binary, fontFamily: fonts.mono, fontSize: 34, fontWeight: 700, color: colors.cyan, lineHeight: 1.3, textShadow: `0 0 12px ${colors.cyan}` }}>
        {["01010111 01101000", "01111001 00100000", "01101001 01110011"].map((row, i) => (
          <div key={row} style={{ opacity: interpolate(frame, [150 + i * 8, 160 + i * 8], [0, 1], clamp), transform: `translateX(${interpolate(frame, [150 + i * 8, 175 + i * 8], [60, 0], clamp)}px)` }}>
            {row}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
