import type { DialogueLine, ReelConfig, SceneConfig, Speaker, VoiceTimings } from "./types";
import { VIDEO } from "./video";

export type LineTiming = {
  /** `<sceneId>-<index>`: names the audio file and the timing entry. */
  key: string;
  index: number;
  speaker: string;
  text: string;
  /** First frame of the line, in the whole reel. */
  from: number;
  /** Length of the line in frames (measured, or estimated). */
  frames: number;
};

export type SceneTiming = {
  id: string;
  index: number;
  /** First frame of the scene in the whole reel (transition into it included). */
  from: number;
  durationInFrames: number;
  lines: LineTiming[];
};

/** Frames into a scene before the first line starts (after the transition). */
export const VOICE_LEAD_IN = 6;
/** Silence between two lines by the same speaker / by different speakers. */
const SAME_SPEAKER_GAP = 5;
const TURN_GAP = 8;
const DEFAULT_HOLD = 0.4;

const ESTIMATE_WPM = 165;
const estimateSeconds = (text: string) => (text.trim().split(/\s+/).length / ESTIMATE_WPM) * 60 + 0.3;

/** A scene's spoken lines; a plain `voiceover` is one line by the narrator. */
export const sceneLines = (scene: SceneConfig): DialogueLine[] =>
  scene.lines ?? (scene.voiceover ? [{ speaker: "narrator", text: scene.voiceover }] : []);

/** The voice settings for a speaker id ("narrator" comes from `reel.voice`). */
export const speakerFor = (reel: ReelConfig, id: string): Speaker => {
  const speaker = reel.speakers?.[id];
  if (speaker) return speaker;
  if (id === "narrator") {
    return { name: "Narrator", kokoroVoice: reel.voice.kokoroVoice, speed: reel.voice.speed, color: "#A78BFA", espeakVoice: reel.voice.espeakVoice };
  }
  throw new Error(`Unknown speaker "${id}" in reel "${reel.id}"`);
};

/**
 * Scenes overlap by `transitionFrames` so transitions can blend them. Lines
 * play one after another inside their scene, and a scene grows to fit its
 * lines. This is the single source of truth for scene, voice, sound and
 * caption timing, shared by the video and the scripts.
 */
export const buildTimeline = (reel: ReelConfig, voice?: VoiceTimings) => {
  const fps = VIDEO.fps;
  const t = reel.transitionFrames;
  let cursor = 0;
  const scenes: SceneTiming[] = reel.scenes.map((scene, index) => {
    const from = index === 0 ? 0 : cursor - t;
    let at = from + (index === 0 ? VOICE_LEAD_IN : t + VOICE_LEAD_IN);
    let previous: string | null = null;
    const lines: LineTiming[] = sceneLines(scene).map((line, i) => {
      const key = `${scene.id}-${i}`;
      if (previous !== null) at += previous === line.speaker ? SAME_SPEAKER_GAP : TURN_GAP;
      at += Math.round((line.pauseBefore ?? 0) * fps);
      const seconds = voice?.lines?.[key]?.durationSec ?? estimateSeconds(line.text);
      const timing = { key, index: i, speaker: line.speaker, text: line.text, from: at, frames: Math.round(seconds * fps) };
      at += timing.frames;
      previous = line.speaker;
      return timing;
    });
    // Room for every line, a short hold, then the transition into the next scene.
    const needed = at - from + Math.round((scene.holdSeconds ?? DEFAULT_HOLD) * fps) + (index < reel.scenes.length - 1 ? t : 0);
    const durationInFrames = Math.max(Math.round(scene.seconds * fps), needed);
    cursor = from + durationInFrames;
    return { id: scene.id, index, from, durationInFrames, lines };
  });
  return { scenes, durationInFrames: cursor, lines: scenes.flatMap((s) => s.lines) };
};
