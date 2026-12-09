/**
 * Writes sidecar subtitles (SRT + WebVTT) and a timestamped voiceover
 * script for a reel. Captions are also burned into the video itself.
 *
 *   npm run subtitles [-- --reel <id>]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildTimeline } from "../src/config/timeline";
import { VIDEO } from "../src/config/video";
import { buildCaptions, toSrt, toVtt } from "../src/subtitles/captions";
import { PROJECT, loadReel, reelArg } from "./lib/reels";

const { reel, voice } = loadReel(reelArg());
const out = join(PROJECT, "out");
mkdirSync(out, { recursive: true });

const cues = buildCaptions(reel, voice);
writeFileSync(join(out, `${reel.id}.srt`), toSrt(cues));
writeFileSync(join(out, `${reel.id}.vtt`), toVtt(cues));

const { scenes, durationInFrames } = buildTimeline(reel, voice);
const sec = (f: number) => (f / VIDEO.fps).toFixed(2).padStart(5, "0");
const script = [
  `# ${reel.topic}`,
  "",
  `Audience: ${reel.audience} · Language: ${reel.language} · Length: ${(durationInFrames / VIDEO.fps).toFixed(1)}s · Style: ${reel.visualStyle}`,
  "",
  "| # | Scene | Beat | Scene time | Voice time | Voiceover |",
  "| --- | --- | --- | --- | --- | --- |",
  ...scenes.map((s, i) => {
    const sc = reel.scenes[i];
    return `| ${i + 1} | ${sc.label} | ${sc.beat} | ${sec(s.from)}–${sec(s.from + s.durationInFrames)} | ${sec(s.voiceFrom)}–${sec(s.voiceFrom + s.voiceFrames)} | ${sc.voiceover} |`;
  }),
  "",
].join("\n");
writeFileSync(join(out, `${reel.id}.voiceover.md`), script);

console.log(`Wrote out/${reel.id}.srt, .vtt and .voiceover.md (${cues.length} captions)`);
