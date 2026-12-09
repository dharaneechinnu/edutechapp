import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { noise2D } from "@remotion/noise";
import { random01 } from "../animations";
import { colors } from "../config/theme";

type Props = {
  count?: number;
  seed?: number;
  palette?: string[];
  /** Upward drift in px per frame. */
  rise?: number;
  opacity?: number;
};

/** Glowing dust that drifts upward with organic noise wobble. */
export const Particles: React.FC<Props> = ({
  count = 46,
  seed = 1,
  palette = [colors.violet, colors.sky, colors.cyan, colors.pink],
  rise = 0.6,
  opacity = 1,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const particles = useMemo(
    () =>
      new Array(count).fill(0).map((_, i) => ({
        x: random01(seed * 100 + i) * width,
        y: random01(seed * 200 + i * 3) * height,
        size: 2 + random01(seed * 300 + i) * 6,
        speed: 0.4 + random01(seed * 400 + i) * 1.2,
        color: palette[i % palette.length],
        twinkle: random01(seed * 500 + i) * 100,
      })),
    [count, seed, width, height, palette],
  );

  return (
    <AbsoluteFill style={{ opacity, pointerEvents: "none" }}>
      {particles.map((p, i) => {
        const y = (((p.y - frame * rise * p.speed) % (height + 40)) + height + 40) % (height + 40) - 20;
        const x = p.x + noise2D(`px${seed}`, i, frame / 140) * 60;
        const alpha = 0.35 + 0.65 * Math.abs(Math.sin((frame + p.twinkle) / 25));
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x,
              top: y,
              width: p.size,
              height: p.size,
              borderRadius: "50%",
              background: p.color,
              opacity: alpha,
              boxShadow: `0 0 ${p.size * 3}px ${p.color}`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
