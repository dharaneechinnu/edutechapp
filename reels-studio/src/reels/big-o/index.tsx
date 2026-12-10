import { defineReel } from "../defineReel";
import reelJson from "./reel.json";
import voiceJson from "./voice-timings.json";
import { FixScene, GrowthScene, HookScene, LinearScene, NestedScene, OutroScene } from "./scenes";

export default defineReel(reelJson, voiceJson, {
  hook: HookScene,
  growth: GrowthScene,
  linear: LinearScene,
  nested: NestedScene,
  fix: FixScene,
  outro: OutroScene,
});
