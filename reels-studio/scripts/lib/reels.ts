import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReelConfig, VoiceTimings } from "../../src/config/types";

export const PROJECT = join(import.meta.dirname, "..", "..");

/** Reads a reel's content and (if generated) its narration timings. */
export const loadReel = (id: string) => {
  const dir = join(PROJECT, "src", "reels", id);
  const reel = JSON.parse(readFileSync(join(dir, "reel.json"), "utf8")) as ReelConfig;
  let voice: VoiceTimings | undefined;
  try {
    voice = JSON.parse(readFileSync(join(dir, "voice-timings.json"), "utf8")) as VoiceTimings;
  } catch {
    voice = undefined;
  }
  return { dir, reel, voice };
};

export const DEFAULT_REEL = "how-chatgpt-works";

/** `--reel <id>` from the command line, or the sample reel. */
export const reelArg = () => {
  const i = process.argv.indexOf("--reel");
  return i > -1 ? process.argv[i + 1] : DEFAULT_REEL;
};
