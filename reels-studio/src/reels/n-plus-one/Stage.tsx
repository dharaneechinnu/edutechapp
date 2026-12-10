import React from "react";
import { interpolate, spring, useVideoConfig } from "remotion";
import { Developer, Dialogue, Robot, type BubbleAnchor, type DevExpression, type DevPose, type RobotExpression } from "../../components";
import { useScene } from "../SceneContext";

/** Bubble positions: each points down at its speaker. */
export const ANCHORS: Record<string, BubbleAnchor> = {
  arjun: { left: 40, bottom: 1920 - 1040, width: 650, tailX: 170 },
  tokki: { right: 40, bottom: 1920 - 1120, width: 640, tailX: 480 },
};

/**
 * The two characters at the bottom of the frame with their speech bubbles.
 * Mouths move whenever their line is playing.
 */
export const Stage: React.FC<{
  arjun?: DevExpression;
  arjunPose?: DevPose;
  /** Extra hop for Arjun (px, negative = up). */
  arjunJump?: number;
  tokki?: RobotExpression;
  /** Frame when Tokki flies in; before it he is off-screen. Default: already there. */
  tokkiEnterAt?: number;
  tokkiWaving?: boolean;
  tokkiArmsUp?: number;
  /** Where the characters look, -1..1 (default: at each other / up at the content). */
  arjunLook?: [number, number];
  tokkiLook?: [number, number];
  /** Clear the last bubble this many frames after its line ends. */
  clearLastAfter?: number;
}> = ({ arjun = "neutral", arjunPose = "none", arjunJump = 0, tokki = "neutral", tokkiEnterAt, tokkiWaving, tokkiArmsUp = 0, arjunLook = [0.6, -0.2], tokkiLook = [-0.6, -0.3], clearLastAfter }) => {
  const { frame, isSpeaking } = useScene();
  const { fps } = useVideoConfig();
  const enter = tokkiEnterAt === undefined ? 1 : spring({ frame: frame - tokkiEnterAt, fps, config: { damping: 11, stiffness: 120, mass: 0.8 } });
  return (
    <>
      <div style={{ position: "absolute", left: -10, top: 1045, transform: `translateY(${arjunJump}px)` }}>
        <Developer size={420} expression={arjun} pose={arjunPose} talking={isSpeaking("arjun")} lookX={arjunLook[0]} lookY={arjunLook[1]} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 770,
          top: 1150,
          opacity: enter > 0.01 ? 1 : 0,
          transform: `translate(${interpolate(enter, [0, 1], [460, 0])}px, ${interpolate(enter, [0, 1], [-500, 0])}px) rotate(${interpolate(enter, [0, 1], [40, 0])}deg)`,
        }}
      >
        <Robot
          size={270}
          expression={tokki}
          talking={isSpeaking("tokki")}
          waving={tokkiWaving}
          armsUp={tokkiArmsUp}
          lookX={tokkiLook[0]}
          lookY={tokkiLook[1]}
        />
      </div>
      <Dialogue anchors={ANCHORS} clearLastAfter={clearLastAfter} />
    </>
  );
};
