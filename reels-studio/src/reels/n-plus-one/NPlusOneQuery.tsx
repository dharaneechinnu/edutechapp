import React from "react";
import { AbsoluteFill } from "remotion";
import { ReelComposition } from "../ReelComposition";
import type { ReelConfig, ReelRenderProps, VoiceTimings } from "../../config/types";
import { CodeScene } from "./scenes/CodeScene";
import { EggsScene } from "./scenes/EggsScene";
import { FixScene } from "./scenes/FixScene";
import { OutroScene } from "./scenes/OutroScene";
import { ResultScene } from "./scenes/ResultScene";
import { SlowScene } from "./scenes/SlowScene";
import { TripsScene } from "./scenes/TripsScene";
import reelJson from "./reel.json";
import voiceJson from "./voice-timings.json";

export const reel = reelJson as ReelConfig;
export const voice = voiceJson as VoiceTimings;

/** Scene id (from reel.json) → the component that animates it. */
const SCENES: Record<string, React.FC> = {
  slow: SlowScene,
  code: CodeScene,
  trips: TripsScene,
  eggs: EggsScene,
  fix: FixScene,
  result: ResultScene,
  outro: OutroScene,
};

export const NPlusOneQuery: React.FC<ReelRenderProps> = (props) => (
  <AbsoluteFill>
    <ReelComposition reel={reel} voice={voice} scenes={SCENES} options={props} />
  </AbsoluteFill>
);
