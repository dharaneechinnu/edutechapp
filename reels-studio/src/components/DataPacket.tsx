import React from "react";
import { pointOnPath } from "../animations";
import { colors, fonts } from "../config/theme";

/**
 * A glowing packet that travels along a motion path — used for API
 * requests and responses between client and server.
 */
export const DataPacket: React.FC<{
  path: string;
  /** 0..1 position along the path. */
  t: number;
  label?: string;
  color?: string;
  trail?: number;
}> = ({ path, t, label, color = colors.cyan, trail = 5 }) => {
  if (t <= 0 || t >= 1) return null;
  const head = pointOnPath(path, t);
  return (
    <>
      {new Array(trail).fill(0).map((_, i) => {
        const p = pointOnPath(path, Math.max(0, t - (i + 1) * 0.025));
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: p.x - 10,
              top: p.y - 10,
              width: 20,
              height: 20,
              borderRadius: 10,
              background: color,
              opacity: 0.45 * (1 - i / trail),
              filter: "blur(4px)",
            }}
          />
        );
      })}
      <div
        style={{
          position: "absolute",
          left: head.x,
          top: head.y,
          transform: "translate(-50%, -50%)",
          padding: "12px 22px",
          borderRadius: 18,
          background: `${color}33`,
          border: `3px solid ${color}`,
          boxShadow: `0 0 30px ${color}, inset 0 0 12px ${color}55`,
          fontFamily: fonts.mono,
          fontWeight: 700,
          fontSize: 28,
          color: colors.text,
          whiteSpace: "nowrap",
        }}
      >
        {label ?? "{ }"}
      </div>
    </>
  );
};
