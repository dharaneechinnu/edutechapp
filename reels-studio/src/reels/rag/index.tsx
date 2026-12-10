import { defineReel } from "../defineReel";
import reelJson from "./reel.json";
import voiceJson from "./voice-timings.json";
import { AugmentScene, ChunksScene, HookScene, MemoryScene, OutroScene, SearchScene } from "./scenes";

export default defineReel(reelJson, voiceJson, {
  hook: HookScene,
  memory: MemoryScene,
  chunks: ChunksScene,
  search: SearchScene,
  augment: AugmentScene,
  outro: OutroScene,
});
