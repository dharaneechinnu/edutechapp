import type { ReelConfig, VoiceTimings } from "./types";
import { VIDEO } from "./video";

export type SceneTiming = {
  id: string;
  index: number;
  /** First frame of the scene in the whole reel (transition into it included). */
  from: number;
  durationInFrames: number;
  /** Frame (whole reel) where the narration for this scene starts. */
  voiceFrom: number;
  /** Length of the narration in frames (measured, or estimated). */
  voiceFrames: number;
};

/** Frames into a scene before narration starts (after the transition). */
export const VOICE_LEAD_IN = 6;

const estimateVoiceSeconds = (text: string, wpm: number) =>
  (text.trim().split(/\s+/).length / wpm) * 60 + 0.3;

/**
 * Scenes overlap by `transitionFrames` so transitions can blend them.
 * This is the single source of truth for scene, narration, sound and
 * caption timing, shared by the video and the scripts.
 */
export const buildTimeline = (reel: ReelConfig, voice?: VoiceTimings) => {
  const fps = VIDEO.fps;
  const t = reel.transitionFrames;
  let cursor = 0;
  const scenes: SceneTiming[] = reel.scenes.map((scene, index) => {
    const durationInFrames = Math.round(scene.seconds * fps);
    const from = index === 0 ? 0 : cursor - t;
    cursor = from + durationInFrames;
    const voiceFrom = from + (index === 0 ? VOICE_LEAD_IN : t + VOICE_LEAD_IN);
    const measured = voice?.scenes[scene.id]?.durationSec;
    const seconds = measured ?? estimateVoiceSeconds(scene.voiceover, reel.voice.wordsPerMinute);
    return {
      id: scene.id,
      index,
      from,
      durationInFrames,
      voiceFrom,
      voiceFrames: Math.round(seconds * fps),
    };
  });
  return { scenes, durationInFrames: cursor };
};
