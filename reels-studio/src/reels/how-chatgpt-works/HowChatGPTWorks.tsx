import React from "react";
import { defineReel } from "../defineReel";
import { AnswerScene } from "./scenes/AnswerScene";
import { GenerateScene } from "./scenes/GenerateScene";
import { HookScene } from "./scenes/HookScene";
import { PredictScene } from "./scenes/PredictScene";
import { ProcessingScene } from "./scenes/ProcessingScene";
import { PromptScene } from "./scenes/PromptScene";
import { TokensScene } from "./scenes/TokensScene";
import reelJson from "./reel.json";
import voiceJson from "./voice-timings.json";

/** Scene id (from reel.json) → the component that animates it. */
const SCENES: Record<string, React.FC> = {
  hook: HookScene,
  prompt: PromptScene,
  tokens: TokensScene,
  processing: ProcessingScene,
  predict: PredictScene,
  generate: GenerateScene,
  answer: AnswerScene,
};

export default defineReel(reelJson, voiceJson, SCENES);
