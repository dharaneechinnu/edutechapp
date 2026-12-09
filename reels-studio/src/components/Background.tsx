import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { colors } from "../config/theme";
import { FloatingCode } from "./FloatingCode";
import { Particles } from "./Particles";

type Props = {
  /** Accent colours of the two moving light blobs. */
  hueA?: string;
  hueB?: string;
  showGrid?: boolean;
  showCode?: boolean;
};

/**
 * Shared animated backdrop: deep navy, two drifting neon glows,
 * a perspective grid floor, floating code and particles.
 */
export const Background: React.FC<Props> = ({
  hueA = colors.purple,
  hueB = colors.blue,
  showGrid = true,
  showCode = true,
}) => {
  const frame = useCurrentFrame();
  const ax = 30 + Math.sin(frame / 80) * 18;
  const ay = 28 + Math.cos(frame / 95) * 10;
  const bx = 70 + Math.cos(frame / 70) * 18;
  const by = 72 + Math.sin(frame / 110) * 10;
  return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, ${colors.bgDeep} 0%, ${colors.bg} 40%, ${colors.navy} 100%)` }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${ax}% ${ay}%, ${hueA}55 0%, transparent 45%), radial-gradient(circle at ${bx}% ${by}%, ${hueB}55 0%, transparent 45%)`,
        }}
      />
      {showGrid ? (
        <div
          style={{
            position: "absolute",
            left: -540,
            right: -540,
            bottom: -200,
            height: 900,
            transform: "perspective(700px) rotateX(62deg)",
            transformOrigin: "50% 100%",
            backgroundImage: `linear-gradient(${colors.purple}55 2px, transparent 2px), linear-gradient(90deg, ${colors.purple}55 2px, transparent 2px)`,
            backgroundSize: "90px 90px",
            backgroundPositionY: `${(frame * 2) % 90}px`,
            maskImage: "linear-gradient(to top, black 10%, transparent 85%)",
            WebkitMaskImage: "linear-gradient(to top, black 10%, transparent 85%)",
          }}
        />
      ) : null}
      {showCode ? <FloatingCode /> : null}
      <Particles />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.65) 100%)" }} />
    </AbsoluteFill>
  );
};
