import { defineReel } from "../defineReel";
import reelJson from "./reel.json";
import voiceJson from "./voice-timings.json";
import { HookScene, ManyScene, OutroScene, RequestScene, ResponseScene, WaiterScene } from "./scenes";

export default defineReel(reelJson, voiceJson, {
  hook: HookScene,
  waiter: WaiterScene,
  request: RequestScene,
  response: ResponseScene,
  many: ManyScene,
  outro: OutroScene,
});
