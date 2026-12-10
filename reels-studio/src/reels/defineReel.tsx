import React from "react";
import { AbsoluteFill } from "remotion";
import type { ReelConfig, ReelRenderProps, VoiceTimings } from "../config/types";
import { ReelComposition } from "./ReelComposition";

export type ReelEntry = {
  reel: ReelConfig;
  voice: VoiceTimings;
  Component: React.FC<ReelRenderProps>;
};

/** Ties a reel's content (reel.json), measured voice and scene components together. */
export const defineReel = (reelJson: unknown, voiceJson: unknown, scenes: Record<string, React.FC>): ReelEntry => {
  const reel = reelJson as ReelConfig;
  const voice = voiceJson as VoiceTimings;
  const Component: React.FC<ReelRenderProps> = (props) => (
    <AbsoluteFill>
      <ReelComposition reel={reel} voice={voice} scenes={scenes} options={props} />
    </AbsoluteFill>
  );
  Component.displayName = reel.compositionId;
  return { reel, voice, Component };
};
