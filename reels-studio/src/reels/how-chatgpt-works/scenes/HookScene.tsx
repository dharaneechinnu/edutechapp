import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SPRINGS, float, springIn } from "../../../animations";
import { Background, Camera, KineticTitle, Robot, SpeechBubble } from "../../../components";
import { colors, fonts } from "../../../config/theme";

const MARKS = [
  { x: 140, y: 760, size: 150, delay: 18, color: colors.violet, rot: -16 },
  { x: 860, y: 700, size: 190, delay: 26, color: colors.cyan, rot: 14 },
  { x: 880, y: 1180, size: 120, delay: 34, color: colors.pink, rot: 22 },
];

/** Scene 1: hook — the robot pops up surrounded by question marks. */
export const HookScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = springIn(frame, fps, 2, SPRINGS.bouncy);
  const robotY = interpolate(enter, [0, 1], [900, 0]);

  return (
    <AbsoluteFill>
      <Background />
      <Camera keys={[{ frame: 0, scale: 1.18 }, { frame: 55, scale: 1 }, { frame: 180, scale: 1.07 }]}>
        {MARKS.map((m, i) => {
          const s = springIn(frame, fps, m.delay, SPRINGS.pop);
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: m.x - m.size / 2,
                top: m.y - m.size / 2 + float(frame, 14, 50, i * 20),
                fontFamily: fonts.sans,
                fontWeight: 900,
                fontSize: m.size,
                color: m.color,
                textShadow: `0 0 30px ${m.color}, 0 0 80px ${m.color}88`,
                transform: `scale(${s}) rotate(${m.rot + float(frame, 8, 60, i * 15)}deg)`,
              }}
            >
              ?
            </div>
          );
        })}

        <KineticTitle
          text="How does ChatGPT actually work?"
          highlight={["ChatGPT", "actually"]}
          delay={24}
          fontSize={104}
          style={{ top: 300, left: 70, right: 70 }}
        />

        <div style={{ position: "absolute", left: 290, top: 790, transform: `translateY(${robotY}px)` }}>
          <Robot size={440} expression={frame < 105 ? "happy" : "excited"} waving={frame > 20 && frame < 110} talking={frame > 8 && frame < 150 && frame % 70 < 55} />
        </div>

        <SpeechBubble delay={108} tail="bottom-left" width={400} fontSize={46} accent={colors.cyan} style={{ left: 610, top: 700 }}>
          Let me show you!
        </SpeechBubble>
      </Camera>
    </AbsoluteFill>
  );
};
