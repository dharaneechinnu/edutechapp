/**
 * Renders a reel to MP4 (H.264, 1080x1920, 30 fps, AAC audio) plus
 * subtitles, or renders preview stills.
 *
 *   npm run render                         # out/how-chatgpt-works.mp4
 *   npm run render -- --reel <id>
 *   npm run render -- --no-captions        # clean video, use the .srt instead
 *   npm run render -- --no-safe-zone       # content fills the whole frame (no feed safe zone)
 *   npm run still                          # one PNG per scene in out/stills/
 *
 * Set REMOTION_BROWSER_EXECUTABLE to use an installed Chrome/Chromium
 * instead of the one Remotion downloads.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { buildTimeline } from "../src/config/timeline";
import { PROJECT, loadReel, reelArg } from "./lib/reels";

const args = process.argv.slice(2);
const { reel, voice } = loadReel(reelArg());
const outDir = join(PROJECT, "out");
mkdirSync(outDir, { recursive: true });

const browser = process.env.REMOTION_BROWSER_EXECUTABLE ? [`--browser-executable=${process.env.REMOTION_BROWSER_EXECUTABLE}`] : [];
const props = JSON.stringify({
  voiceover: !args.includes("--no-voice"),
  music: !args.includes("--no-music"),
  captions: !args.includes("--no-captions"),
  soundEffects: !args.includes("--no-sfx"),
  progressBar: args.includes("--progress-bar"),
  safeZone: !args.includes("--no-safe-zone"),
});

const remotion = (cmd: string[]) => {
  const result = spawnSync("npx", ["remotion", ...cmd, ...browser, `--props=${props}`], { cwd: PROJECT, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

if (args.includes("--still")) {
  const stillsDir = join(outDir, "stills");
  mkdirSync(stillsDir, { recursive: true });
  const { scenes } = buildTimeline(reel, voice);
  scenes.forEach((s, i) => {
    const frame = s.from + Math.round(s.durationInFrames * 0.7);
    remotion(["still", reel.compositionId, join(stillsDir, `${reel.id}-${i + 1}-${s.id}.png`), `--frame=${frame}`]);
  });
} else {
  const file = join(outDir, `${reel.id}.mp4`);
  remotion(["render", reel.compositionId, file]);
  spawnSync("npx", ["tsx", "scripts/subtitles.ts", "--reel", reel.id], { cwd: PROJECT, stdio: "inherit" });
  console.log(`\nDone: ${file}`);
}
