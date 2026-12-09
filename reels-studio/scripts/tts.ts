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
 *   kokoro     natural neural voices (default af_heart, professional US female). Free, offline, CPU.
 *   piper      neural voice. Install piper and set PIPER_MODEL to an .onnx voice.
 *   espeak-ng  robotic fallback (apt install espeak-ng / brew install espeak-ng).
 *   say        built into macOS.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { VoiceTimings } from "../src/config/types";
import { buildTimeline } from "../src/config/timeline";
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
  writeFileSync(join(dir, "voice-timings.json"), JSON.stringify({ engine: "none", generatedAt: null, scenes: {} }, null, 2) + "\n");
  process.exit(0);
}

const ffmpeg = (args: string[]) => execFileSync("ffmpeg", ["-y", "-hide_banner", "-nostats", ...args], { stdio: ["ignore", "pipe", "pipe"] });
const duration = (file: string) =>
  Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());

const raws = reel.scenes.map((scene) => ({ scene, raw: join(outDir, `${scene.id}.raw.wav`), out: join(outDir, `${scene.id}.wav`) }));

// 1. Speak every line.
if (engine === "kokoro") {
  const lang = reel.voice.kokoroVoice.startsWith("b") ? "en-gb" : "en-us";
  execFileSync(
    "python3",
    ["-I", join(PROJECT, "scripts", "kokoro_tts.py"), KOKORO_DIR, reel.voice.kokoroVoice, String(reel.voice.speed), lang],
    { input: JSON.stringify(raws.map((r) => ({ text: r.scene.voiceover, out: r.raw }))), stdio: ["pipe", "inherit", "inherit"] },
  );
} else {
  for (const { scene, raw } of raws) {
    const text = scene.voiceover;
    if (engine === "piper") {
      execFileSync("piper", ["--model", process.env.PIPER_MODEL!, "--output_file", raw], { input: text });
    } else if (engine === "espeak-ng") {
      execFileSync("espeak-ng", ["-v", reel.voice.espeakVoice, "-s", String(reel.voice.wordsPerMinute), "-w", raw, text]);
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
  engine: engine === "kokoro" ? `kokoro:${reel.voice.kokoroVoice}` : engine,
  generatedAt: new Date().toISOString(),
  scenes: Object.fromEntries(
    raws.map(({ scene, out }) => [scene.id, { file: `audio/${reel.id}/voice/${scene.id}.wav`, durationSec: Number(duration(out).toFixed(3)) }]),
  ),
};
writeFileSync(join(dir, "voice-timings.json"), JSON.stringify(timings, null, 2) + "\n");

// 3. Check every clip fits before the next scene's narration starts.
const { scenes } = buildTimeline(reel, timings);
let ok = true;
console.log(`\nNarration (${timings.engine}) for "${reel.topic}":`);
scenes.forEach((s, i) => {
  const next = scenes[i + 1];
  const room = ((next ? next.voiceFrom : s.from + s.durationInFrames) - s.voiceFrom) / VIDEO.fps;
  const len = timings.scenes[s.id].durationSec;
  const fits = len <= room;
  ok &&= fits;
  console.log(`  ${fits ? "ok  " : "LONG"} ${s.id.padEnd(12)} ${len.toFixed(2)}s of ${room.toFixed(2)}s`);
});
if (!ok) {
  console.warn("\nSome narration is longer than its scene. Shorten the text, raise the speed, or lengthen the scene in reel.json.");
  process.exitCode = 1;
}
