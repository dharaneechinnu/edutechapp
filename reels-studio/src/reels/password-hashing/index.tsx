import { defineReel } from "../defineReel";
import reelJson from "./reel.json";
import voiceJson from "./voice-timings.json";
import { HashScene, HookScene, LoginScene, OutroScene, SaltScene, SlowScene } from "./scenes";

export default defineReel(reelJson, voiceJson, {
  hook: HookScene,
  hash: HashScene,
  login: LoginScene,
  salt: SaltScene,
  slow: SlowScene,
  outro: OutroScene,
});
