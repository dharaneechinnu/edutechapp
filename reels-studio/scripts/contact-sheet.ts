/**
 * Quick visual check without watching the whole video: renders frames at
 * a fixed interval and tiles them into one image.
 *
 *   npm run preview:sheet                       # every 1.5 s
 *   npm run preview:sheet -- --every 15 --from 0 --to 300
 *
 * Output: out/<reel>-sheet.png
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { buildTimeline } from "../src/config/timeline";
import { PROJECT, loadReel, reelArg } from "./lib/reels";

const arg = (name: string, fallback: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? Number(process.argv[i + 1]) : fallback;
};

const { reel, voice } = loadReel(reelArg());
const total = buildTimeline(reel, voice).durationInFrames;
const every = arg("every", 45);
const from = arg("from", 0);
const to = Math.min(arg("to", total - 1), total - 1);
const cols = arg("cols", 6);

const tmp = join(PROJECT, "out", ".sheet");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });

const serveUrl = await bundle({ entryPoint: join(PROJECT, "src", "index.ts") });
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE ?? null;
const inputProps = { voiceover: false, music: false, captions: true, soundEffects: false };
const composition = await selectComposition({ serveUrl, id: reel.compositionId, inputProps, browserExecutable });

const files: string[] = [];
for (let frame = from; frame <= to; frame += every) {
  const output = join(tmp, `${String(frame).padStart(5, "0")}.png`);
  await renderStill({ composition, serveUrl, output, frame, inputProps, scale: 0.25, browserExecutable });
  files.push(output);
  process.stdout.write(`\rframe ${frame}/${to}`);
}

const out = join(PROJECT, "out", `${reel.id}-sheet.png`);
const rows = Math.ceil(files.length / cols);
execFileSync("ffmpeg", [
  "-y",
  "-loglevel",
  "error",
  "-framerate",
  "1",
  "-pattern_type",
  "glob",
  "-i",
  join(tmp, "*.png"),
  "-vf",
  `drawtext=text='%{frame_num}':x=8:y=8:fontsize=18:fontcolor=white:box=1:boxcolor=black@0.6:start_number=0,tile=${cols}x${rows}:padding=4:color=black`,
  "-frames:v",
  "1",
  out,
]);
rmSync(tmp, { recursive: true, force: true });
console.log(`\nWrote ${out} (${files.length} frames, every ${every} frames from ${from})`);
