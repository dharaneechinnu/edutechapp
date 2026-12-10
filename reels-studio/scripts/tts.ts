/**
 * Generates the narration for a reel with a LOCAL text-to-speech engine
 * (no paid APIs) and records how long each clip is, so captions and
 * music ducking follow the real voice.
 *
 *   npm run setup:voice                     # once: installs the Kokoro neural voice
 *   npm run audio:voice                     # sample reel, best engine found
 *   npm run audio:voice -- --reel <id>
 *   TTS_ENGINE=espeak-ng npm run audio:voice
 *
 * Engines, in the order "auto" tries them:
 *   kokoro     natural neural voices (each speaker has its own). Free, offline, CPU.
 *   piper      neural voice. Install piper and set PIPER_MODEL to an .onnx voice.
 *   espeak-ng  robotic fallback (apt install espeak-ng / brew install espeak-ng).
 *   say        built into macOS.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { VoiceTimings } from "../src/config/types";
import { buildTimeline, sceneLines, speakerFor } from "../src/config/timeline";
import { VIDEO } from "../src/config/video";
import { PROJECT, loadReel, reelArg } from "./lib/reels";

const KOKORO_DIR = process.env.KOKORO_DIR ?? join(homedir(), ".cache", "reels-studio", "kokoro");

const has = (bin: string) => spawnSync("which", [bin]).status === 0;
const hasKokoro = () =>
  existsSync(join(KOKORO_DIR, "kokoro-v1.0.onnx")) &&
  spawnSync("python3", ["-c", "import kokoro_onnx, soundfile"]).status === 0;

const pickEngine = (wanted: string) => {
  if (wanted !== "auto") return wanted;
  if (hasKokoro()) return "kokoro";
  if (has("piper") && process.env.PIPER_MODEL) return "piper";
  if (has("espeak-ng")) {
    console.warn("Using the robotic espeak-ng voice. Run `npm run setup:voice` for the natural Kokoro voice.");
    return "espeak-ng";
  }
  if (has("say")) return "say";
  return "none";
};

const { dir, reel } = loadReel(reelArg());
const engine = pickEngine(process.env.TTS_ENGINE ?? reel.voice.engine);
const outDir = join(PROJECT, "public", "audio", reel.id, "voice");
mkdirSync(outDir, { recursive: true });

if (engine === "none") {
  console.warn("No local TTS engine found. Run `npm run setup:voice`. The reel will render without narration.");
  writeFileSync(join(dir, "voice-timings.json"), JSON.stringify({ engine: "none", generatedAt: null, lines: {} }, null, 2) + "\n");
  process.exit(0);
}

const ffmpeg = (args: string[]) => execFileSync("ffmpeg", ["-y", "-hide_banner", "-nostats", ...args], { stdio: ["ignore", "pipe", "pipe"] });
const duration = (file: string) =>
  Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());

const raws = reel.scenes.flatMap((scene) =>
  sceneLines(scene).map((line, i) => {
    const key = `${scene.id}-${i}`;
    return { key, line, speaker: speakerFor(reel, line.speaker), raw: join(outDir, `${key}.raw.wav`), out: join(outDir, `${key}.wav`) };
  }),
);

// Old clips (renamed or removed lines) would otherwise linger in public/.
for (const file of readdirSync(outDir)) if (file.endsWith(".wav")) rmSync(join(outDir, file));

// 1. Speak every line, each in its speaker's voice.
if (engine === "kokoro") {
  execFileSync("python3", ["-I", join(PROJECT, "scripts", "kokoro_tts.py"), KOKORO_DIR], {
    input: JSON.stringify(
      raws.map((r) => ({
        text: r.line.text,
        out: r.raw,
        voice: r.speaker.kokoroVoice,
        speed: r.speaker.speed ?? 1,
        lang: r.speaker.kokoroVoice.startsWith("b") ? "en-gb" : "en-us",
      })),
    ),
    stdio: ["pipe", "inherit", "inherit"],
  });
} else {
  for (const { line, speaker, raw } of raws) {
    const text = line.text;
    if (engine === "piper") {
      execFileSync("piper", ["--model", process.env.PIPER_MODEL!, "--output_file", raw], { input: text });
    } else if (engine === "espeak-ng") {
      execFileSync("espeak-ng", ["-v", speaker.espeakVoice ?? reel.voice.espeakVoice, "-s", String(reel.voice.wordsPerMinute), "-w", raw, text]);
    } else if (engine === "say") {
      const aiff = raw.replace(/\.wav$/, ".aiff");
      execFileSync("say", ["-r", String(reel.voice.wordsPerMinute), "-o", aiff, text]);
      ffmpeg(["-i", aiff, raw]);
      rmSync(aiff);
    } else {
      throw new Error(`Unknown TTS engine "${engine}"`);
    }
  }
}

// 2. Clean up gently: trim silence, remove rumble, then two-pass loudness
//    normalisation to -16 LUFS. Linear mode keeps the natural dynamics
//    (no pumping), unlike one-pass loudnorm on short clips.
const TRIM = [
  "silenceremove=start_periods=1:start_threshold=-55dB",
  "areverse",
  "silenceremove=start_periods=1:start_threshold=-55dB",
  "areverse",
  "highpass=f=70",
].join(",");

for (const { raw, out } of raws) {
  const log = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", raw, "-af", `${TRIM},loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json`, "-f", "null", "-"]).stderr.toString();
  const m = JSON.parse(log.slice(log.lastIndexOf("{"), log.lastIndexOf("}") + 1));
  const norm = `loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  // A short fade at each end avoids clicks; 48 kHz matches the video's audio track.
  ffmpeg([
    "-i",
    raw,
    "-af",
    `${TRIM},${norm},aresample=48000,afade=t=in:d=0.02,areverse,afade=t=in:d=0.06,areverse`,
    "-ac",
    "1",
    "-c:a",
    "pcm_s16le",
    out,
  ]);
  rmSync(raw);
}

const timings: VoiceTimings = {
  engine,
  generatedAt: new Date().toISOString(),
  lines: Object.fromEntries(
    raws.map(({ key, line, out }) => [
      key,
      { file: `audio/${reel.id}/voice/${key}.wav`, durationSec: Number(duration(out).toFixed(3)), speaker: line.speaker },
    ]),
  ),
};
writeFileSync(join(dir, "voice-timings.json"), JSON.stringify(timings, null, 2) + "\n");

// 3. Report: scenes grow to fit their lines, so show each scene's length.
const { scenes, durationInFrames } = buildTimeline(reel, timings);
console.log(`\nVoice (${engine}) for "${reel.topic}":`);
scenes.forEach((s, i) => {
  const configured = reel.scenes[i].seconds;
  const actual = s.durationInFrames / VIDEO.fps;
  const grew = actual > configured + 0.01 ? `  (grew from ${configured}s to fit the lines)` : "";
  console.log(`  ${s.id.padEnd(12)} ${actual.toFixed(2)}s, ${s.lines.length} line${s.lines.length === 1 ? "" : "s"}${grew}`);
});
const total = durationInFrames / VIDEO.fps;
console.log(`  total        ${total.toFixed(1)}s (target ${reel.targetSeconds}s)`);
if (total > 60) {
  console.warn("\nLonger than 60 s: Reels and Shorts may cut it. Trim some lines.");
  process.exitCode = 1;
}
