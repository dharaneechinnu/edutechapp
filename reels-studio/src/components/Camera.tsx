import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { keyframes } from "../animations";

export type CameraKey = { frame: number; scale?: number; x?: number; y?: number; rotate?: number };

/**
 * Virtual camera: zooms, pans and tilts its children between keyframes,
 * like a camera move in an animated film.
 */
export const Camera: React.FC<{ keys: CameraKey[]; children: React.ReactNode; originY?: string }> = ({ keys, children, originY = "50%" }) => {
  const frame = useCurrentFrame();
  const track = (prop: keyof Omit<CameraKey, "frame">, fallback: number) => {
    let last = fallback;
    const points: Array<[number, number]> = keys.map((k) => {
      last = k[prop] ?? last;
      return [k.frame, last];
    });
    return points.length === 1 ? points[0][1] : keyframes(frame, points);
  };
  const scale = track("scale", 1);
  const x = track("x", 0);
  const y = track("y", 0);
  const rotate = track("rotate", 0);
  return (
    <AbsoluteFill style={{ transform: `translate(${x}px, ${y}px) scale(${scale}) rotate(${rotate}deg)`, transformOrigin: `50% ${originY}` }}>
      {children}
    </AbsoluteFill>
  );
};
