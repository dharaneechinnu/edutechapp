import React from "react";
import { useCurrentFrame } from "remotion";
import type { SceneTiming } from "../config/timeline";
import { colors, fonts } from "../config/theme";

/**
 * Story-style segmented progress bar at the top of the reel, one segment
 * per scene, with the current scene's label.
 */
export const ProgressIndicator: React.FC<{ scenes: SceneTiming[]; labels: string[]; top?: number }> = ({ scenes, labels, top = 150 }) => {
  const frame = useCurrentFrame();
  const currentIndex = Math.max(0, scenes.findIndex((_, i) => frame < (scenes[i + 1]?.from ?? Infinity) + 1));
  return (
    <div style={{ position: "absolute", top, left: 60, right: 60 }}>
      <div style={{ display: "flex", gap: 10 }}>
        {scenes.map((s, i) => {
          const end = scenes[i + 1]?.from ?? s.from + s.durationInFrames;
          const p = Math.max(0, Math.min(1, (frame - s.from) / (end - s.from)));
          return (
            <div key={s.id} style={{ flex: 1, height: 8, borderRadius: 4, background: "rgba(255,255,255,0.14)", overflow: "hidden" }}>
              <div
                style={{
                  width: `${p * 100}%`,
                  height: "100%",
                  borderRadius: 4,
                  background: `linear-gradient(90deg, ${colors.violet}, ${colors.cyan})`,
                  boxShadow: `0 0 12px ${colors.cyan}`,
                }}
              />
            </div>
          );
        })}
      </div>
      <div
        style={{
          marginTop: 16,
          display: "flex",
          justifyContent: "space-between",
          fontFamily: fonts.mono,
          fontSize: 24,
          fontWeight: 600,
          letterSpacing: 2,
          color: colors.muted,
          textTransform: "uppercase",
        }}
      >
        <span>{labels[currentIndex]}</span>
        <span>
          {currentIndex + 1}/{scenes.length}
        </span>
      </div>
    </div>
  );
};
