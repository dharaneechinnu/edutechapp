import { defineReel } from "../defineReel";
import reelJson from "./reel.json";
import voiceJson from "./voice-timings.json";
import { ConnectScene, DnsScene, HookScene, OutroScene, RenderScene, RequestScene } from "./scenes";

export default defineReel(reelJson, voiceJson, {
  hook: HookScene,
  dns: DnsScene,
  connect: ConnectScene,
  request: RequestScene,
  render: RenderScene,
  outro: OutroScene,
});
