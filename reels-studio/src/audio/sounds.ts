import { staticFile } from "remotion";
import type { SoundName } from "../config/types";

/**
 * Sound effects and music are synthesised locally by
 * scripts/generate-audio.ts (no downloads, no licences to track).
 */
export const sfxFile = (name: SoundName) => staticFile(`audio/sfx/${name}.wav`);
export const voiceFile = (reelId: string, lineKey: string) => staticFile(`audio/${reelId}/voice/${lineKey}.wav`);
