import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import type { TransitionPresentation, TransitionPresentationComponentProps } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import { iris } from "@remotion/transitions/iris";
import type { SceneConfig } from "../config/types";
import { VIDEO } from "../config/video";

type ZoomProps = Record<string, never>;

/** Camera "punches through" the old scene into the new one. */
const ZoomThrough: React.FC<TransitionPresentationComponentProps<ZoomProps>> = ({
  children,
  presentationDirection,
  presentationProgress: p,
}) => {
  const entering = presentationDirection === "entering";
  const scale = entering ? interpolate(p, [0, 1], [0.7, 1]) : interpolate(p, [0, 1], [1, 1.8]);
  const opacity = entering ? interpolate(p, [0, 0.6], [0, 1], { extrapolateRight: "clamp" }) : interpolate(p, [0.2, 1], [1, 0], { extrapolateLeft: "clamp" });
  const blur = entering ? interpolate(p, [0, 1], [12, 0]) : interpolate(p, [0, 1], [0, 16]);
  return (
    <AbsoluteFill style={{ transform: `scale(${scale})`, opacity, filter: `blur(${blur}px)` }}>{children}</AbsoluteFill>
  );
};

const zoomThrough = (): TransitionPresentation<ZoomProps> => ({ component: ZoomThrough, props: {} });

/** Fast camera whip-pan with motion blur. */
const WhipPan: React.FC<TransitionPresentationComponentProps<ZoomProps>> = ({ children, presentationDirection, presentationProgress: p }) => {
  const entering = presentationDirection === "entering";
  const x = entering ? interpolate(p, [0, 1], [VIDEO.width, 0]) : interpolate(p, [0, 1], [0, -VIDEO.width]);
  const speed = Math.sin(p * Math.PI);
  return (
    <AbsoluteFill style={{ transform: `translateX(${x}px) skewX(${(entering ? -1 : 1) * speed * 8}deg)`, filter: `blur(${speed * 22}px)` }}>
      {children}
    </AbsoluteFill>
  );
};

/** Digital glitch: RGB split, jitter and scanline flicker. */
const Glitch: React.FC<TransitionPresentationComponentProps<ZoomProps>> = ({ children, presentationDirection, presentationProgress: p }) => {
  const entering = presentationDirection === "entering";
  const amount = Math.sin(p * Math.PI);
  const step = Math.floor(p * 14);
  const jitter = ((step * 37) % 11) - 5;
  const visible = entering ? p > 0.5 || step % 3 === 0 : p < 0.5 || step % 3 === 1;
  return (
    <AbsoluteFill
      style={{
        opacity: visible ? 1 : 0,
        transform: `translate(${jitter * amount * 8}px, ${((step * 13) % 7 - 3) * amount * 4}px)`,
        filter: `drop-shadow(${12 * amount}px 0 0 rgba(255,40,120,0.8)) drop-shadow(${-12 * amount}px 0 0 rgba(40,230,255,0.8)) saturate(${1 + amount})`,
      }}
    >
      {children}
      <AbsoluteFill
        style={{
          background: "repeating-linear-gradient(0deg, rgba(255,255,255,0.08) 0 2px, transparent 2px 6px)",
          opacity: amount,
        }}
      />
    </AbsoluteFill>
  );
};

type AnyPresentation = TransitionPresentation<Record<string, unknown>>;

export const presentationFor = (
  kind: SceneConfig["transitionOut"],
): AnyPresentation => {
  switch (kind) {
    case "slide-left":
      return slide({ direction: "from-right" }) as unknown as AnyPresentation;
    case "slide-up":
      return slide({ direction: "from-bottom" }) as unknown as AnyPresentation;
    case "wipe":
      return wipe({ direction: "from-left" }) as unknown as AnyPresentation;
    case "iris":
      return iris({ width: VIDEO.width, height: VIDEO.height }) as unknown as AnyPresentation;
    case "whip":
      return { component: WhipPan, props: {} } as unknown as AnyPresentation;
    case "glitch":
      return { component: Glitch, props: {} } as unknown as AnyPresentation;
    case "zoom":
      return zoomThrough() as unknown as AnyPresentation;
    case "fade":
    default:
      return fade() as unknown as AnyPresentation;
  }
};
