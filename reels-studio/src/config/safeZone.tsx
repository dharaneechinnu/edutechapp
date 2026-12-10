import React, { createContext, useContext } from "react";
import { AbsoluteFill } from "remotion";

/**
 * Feed safe zone. Reels and Shorts players crop the sides on tall phones and lay their
 * caption, buttons and nav over the bottom of the frame. With the safe zone on, each
 * scene's content is drawn smaller, in the top-centre of the frame, while the background
 * still fills the whole frame edge to edge.
 *
 * Content point (x, y) lands at (540 + scale * (x - 540), top + scale * y).
 */
export type SafeZone = { scale: number; top: number };

/** Content spans about 6%-86% of the height and keeps a 10% margin on each side. */
export const FEED_SAFE_ZONE: SafeZone = { scale: 0.8, top: 110 };
const FULL_FRAME: SafeZone = { scale: 1, top: 0 };

const SafeZoneContext = createContext<SafeZone>(FULL_FRAME);
export const useSafeZone = () => useContext(SafeZoneContext);

const ORIGIN = "540px 0px";

/** Draws a scene's content inside the safe zone. */
export const SafeZoneFrame: React.FC<{ zone: SafeZone; children: React.ReactNode }> = ({ zone, children }) => {
  if (zone.scale === 1 && zone.top === 0) return <>{children}</>;
  return (
    <SafeZoneContext.Provider value={zone}>
      <AbsoluteFill style={{ transformOrigin: ORIGIN, transform: `translateY(${zone.top}px) scale(${zone.scale})` }}>{children}</AbsoluteFill>
    </SafeZoneContext.Provider>
  );
};

/** Undoes the safe-zone transform, so what it wraps (the background) fills the whole frame. */
export const FullBleed: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => {
  const { scale, top } = useSafeZone();
  const undo = scale === 1 && top === 0 ? undefined : `translateY(${-top / scale}px) scale(${1 / scale})`;
  return <AbsoluteFill style={{ ...style, transformOrigin: ORIGIN, transform: undo }}>{children}</AbsoluteFill>;
};
