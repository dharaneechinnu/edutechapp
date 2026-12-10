/**
 * Writes sidecar subtitles (SRT + WebVTT) and a timestamped voiceover
 * script for a reel. Captions are also burned into the video itself.
 *
 *   npm run subtitles [-- --reel <id>]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildTimeline, speakerFor } from "../src/config/timeline";
import { VIDEO } from "../src/config/video";
import { buildCaptions, toSrt, toVtt } from "../src/subtitles/captions";
import { PROJECT, loadReel, reelArg } from "./lib/reels";

const { reel, voice } = loadReel(reelArg());
const out = join(PROJECT, "out");
mkdirSync(out, { recursive: true });

const cues = buildCaptions(reel, voice);
// Conversation reels name the speaker on each subtitle.
const label = reel.speakers ? (id: string) => speakerFor(reel, id).name : undefined;
writeFileSync(join(out, `${reel.id}.srt`), toSrt(cues, label));
writeFileSync(join(out, `${reel.id}.vtt`), toVtt(cues, label));

const { scenes, durationInFrames } = buildTimeline(reel, voice);
const sec = (f: number) => (f / VIDEO.fps).toFixed(2).padStart(5, "0");
const script = [
  `# ${reel.topic}`,
  "",
  `Audience: ${reel.audience} · Language: ${reel.language} · Length: ${(durationInFrames / VIDEO.fps).toFixed(1)}s · Style: ${reel.visualStyle}`,
  "",
  "| # | Scene | Beat | Scene time | Line time | Speaker | Line |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  ...scenes.flatMap((s, i) => {
    const sc = reel.scenes[i];
    return s.lines.map(
      (l, j) =>
        `| ${j === 0 ? i + 1 : ""} | ${j === 0 ? sc.label : ""} | ${j === 0 ? sc.beat : ""} | ${j === 0 ? `${sec(s.from)}–${sec(s.from + s.durationInFrames)}` : ""} | ${sec(l.from)}–${sec(l.from + l.frames)} | ${speakerFor(reel, l.speaker).name} | ${l.text} |`,
    );
  }),
  "",
].join("\n");
writeFileSync(join(out, `${reel.id}.voiceover.md`), script);

console.log(`Wrote out/${reel.id}.srt, .vtt and .voiceover.md (${cues.length} captions)`);
