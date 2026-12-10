import { defineReel } from "../defineReel";
import reelJson from "./reel.json";
import voiceJson from "./voice-timings.json";
import { DenoiseScene, HookScene, NoiseScene, OutroScene, PromptScene, SeedsScene } from "./scenes";

export default defineReel(reelJson, voiceJson, {
  hook: HookScene,
  noise: NoiseScene,
  denoise: DenoiseScene,
  prompt: PromptScene,
  seeds: SeedsScene,
  outro: OutroScene,
});
