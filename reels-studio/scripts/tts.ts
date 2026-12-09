/**
 * Generates the narration for a reel with a LOCAL text-to-speech engine
 * (no paid APIs) and records how long each clip is, so captions and
 * music ducking follow the real voice.
 *
 *   npm run audio:voice                     # sample reel, best engine found
 *   npm run audio:voice -- --reel <id>
 *   TTS_ENGINE=espeak-ng npm run audio:voice
 *
 * Engines, in the order "auto" tries them:
 *   piper      natural neural voice. Install piper and set PIPER_MODEL to an .onnx voice.
 *   espeak-ng  robotic but tiny and everywhere (apt install espeak-ng / brew install espeak-ng).
 *   say        built into macOS.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { VoiceTimings } from "../src/config/types";
import { buildTimeline } from "../src/config/timeline";
import { VIDEO } from "../src/config/video";
import { PROJECT, loadReel, reelArg } from "./lib/reels";

const has = (bin: string) => spawnSync("which", [bin]).status === 0;

const pickEngine = (wanted: string) => {
  if (wanted !== "auto") return wanted;
  if (has("piper") && process.env.PIPER_MODEL) return "piper";
  if (has("espeak-ng")) return "espeak-ng";
  if (has("say")) return "say";
  return "none";
};

const { dir, reel } = loadReel(reelArg());
const engine = pickEngine(process.env.TTS_ENGINE ?? reel.voice.engine);
const outDir = join(PROJECT, "public", "audio", reel.id, "voice");
mkdirSync(outDir, { recursive: true });

if (engine === "none") {
  console.warn("No local TTS engine found. Install espeak-ng or piper. The reel will render without narration.");
  writeFileSync(join(dir, "voice-timings.json"), JSON.stringify({ engine: "none", generatedAt: null, scenes: {} }, null, 2) + "\n");
  process.exit(0);
}

const duration = (file: string) =>
  Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());

const timings: VoiceTimings = { engine, generatedAt: new Date().toISOString(), scenes: {} };

for (const scene of reel.scenes) {
  const raw = join(outDir, `${scene.id}.raw.wav`);
  const out = join(outDir, `${scene.id}.wav`);
  const text = scene.voiceover;
  if (engine === "piper") {
    execFileSync("piper", ["--model", process.env.PIPER_MODEL!, "--output_file", raw], { input: text });
  } else if (engine === "espeak-ng") {
    execFileSync("espeak-ng", ["-v", reel.voice.espeakVoice, "-s", String(reel.voice.wordsPerMinute), "-p", "48", "-g", "2", "-w", raw, text]);
  } else if (engine === "say") {
    execFileSync("say", ["-r", String(reel.voice.wordsPerMinute), "-o", raw.replace(/\.wav$/, ".aiff"), text]);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", raw.replace(/\.wav$/, ".aiff"), raw]);
    rmSync(raw.replace(/\.wav$/, ".aiff"));
  } else {
    throw new Error(`Unknown TTS engine "${engine}"`);
  }
  // Clean up: trim silence, warm EQ, gentle compression, loudness to -16 LUFS, 44.1 kHz.
  execFileSync("ffmpeg", [
    "-y",
    "-loglevel",
    "error",
    "-i",
    raw,
    "-af",
    [
      "silenceremove=start_periods=1:start_threshold=-50dB",
      "areverse",
      "silenceremove=start_periods=1:start_threshold=-50dB",
      "areverse",
      "highpass=f=80",
      "equalizer=f=220:t=q:w=1:g=3",
      "equalizer=f=3500:t=q:w=1.5:g=2",
      "acompressor=threshold=-18dB:ratio=3:attack=5:release=80",
      "loudnorm=I=-16:TP=-1.5:LRA=7",
    ].join(","),
    "-ar",
    "44100",
    "-ac",
    "1",
    out,
  ]);
  rmSync(raw);
  timings.scenes[scene.id] = { file: `audio/${reel.id}/voice/${scene.id}.wav`, durationSec: Number(duration(out).toFixed(3)) };
}

writeFileSync(join(dir, "voice-timings.json"), JSON.stringify(timings, null, 2) + "\n");

// Check every clip fits before the next scene's narration starts.
const { scenes } = buildTimeline(reel, timings);
let ok = true;
console.log(`\nNarration (${engine}) for "${reel.topic}":`);
scenes.forEach((s, i) => {
  const next = scenes[i + 1];
  const room = ((next ? next.voiceFrom : s.from + s.durationInFrames) - s.voiceFrom) / VIDEO.fps;
  const len = timings.scenes[s.id].durationSec;
  const fits = len <= room;
  ok &&= fits;
  console.log(`  ${fits ? "ok  " : "LONG"} ${s.id.padEnd(12)} ${len.toFixed(2)}s of ${room.toFixed(2)}s`);
});
if (!ok) {
  console.warn("\nSome narration is longer than its scene. Shorten the text, raise wordsPerMinute, or lengthen the scene in reel.json.");
  process.exitCode = 1;
}
