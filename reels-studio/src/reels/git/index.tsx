import { defineReel } from "../defineReel";
import reelJson from "./reel.json";
import voiceJson from "./voice-timings.json";
import { BranchScene, CommitsScene, HookScene, MergeScene, OutroScene, RestoreScene } from "./scenes";

export default defineReel(reelJson, voiceJson, {
  hook: HookScene,
  commits: CommitsScene,
  branch: BranchScene,
  merge: MergeScene,
  restore: RestoreScene,
  outro: OutroScene,
});
