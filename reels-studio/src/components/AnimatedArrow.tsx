import React from "react";
import { useCurrentFrame } from "remotion";
import { evolvePath } from "@remotion/paths";
import { pointOnPath } from "../animations";
import { colors } from "../config/theme";

/**
 * Arrow that draws itself along any SVG path. Coordinates are in the
 * parent's pixel space (the SVG covers the whole frame by default).
 */
export const AnimatedArrow: React.FC<{
  path: string;
  /** 0..1 how much of the arrow is drawn. */
  progress: number;
  color?: string;
  width?: number;
  /** Animated dashes flowing along the arrow once drawn. */
  flowing?: boolean;
  head?: boolean;
}> = ({ path, progress, color = colors.cyan, width = 8, flowing = false, head = true }) => {
  const frame = useCurrentFrame();
  const { strokeDasharray, strokeDashoffset } = evolvePath(Math.max(0.0001, progress), path);
  const tip = pointOnPath(path, progress);
  return (
    <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", pointerEvents: "none" }}>
      <path d={path} stroke={color} strokeOpacity={0.25} strokeWidth={width * 2.4} fill="none" strokeLinecap="round" strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset} style={{ filter: `blur(6px)` }} />
      <path d={path} stroke={color} strokeWidth={width} fill="none" strokeLinecap="round" strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset} />
      {flowing && progress >= 1 ? (
        <path d={path} stroke="#fff" strokeOpacity={0.8} strokeWidth={width * 0.45} fill="none" strokeLinecap="round" strokeDasharray="4 34" strokeDashoffset={-frame * 3} />
      ) : null}
      {head && progress > 0.02 ? (
        <g transform={`translate(${tip.x} ${tip.y}) rotate(${tip.angle})`}>
          <path d={`M ${-width * 2.6} ${-width * 2} L ${width * 0.8} 0 L ${-width * 2.6} ${width * 2} Z`} fill={color} />
        </g>
      ) : null}
    </svg>
  );
};
