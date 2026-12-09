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
    case "zoom":
      return zoomThrough() as unknown as AnyPresentation;
    case "fade":
    default:
      return fade() as unknown as AnyPresentation;
  }
};
