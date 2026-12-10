import { defineReel } from "../defineReel";
import reelJson from "./reel.json";
import voiceJson from "./voice-timings.json";
import { CompareScene, HookScene, NosqlScene, OutroScene, SqlScene, VerdictScene } from "./scenes";

export default defineReel(reelJson, voiceJson, {
  hook: HookScene,
  sql: SqlScene,
  nosql: NosqlScene,
  compare: CompareScene,
  verdict: VerdictScene,
  outro: OutroScene,
});
