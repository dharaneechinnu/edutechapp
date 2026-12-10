/**
 * The content structure of one reel. A reel is written as JSON
 * (src/reels/<id>/reel.json) so writers can change the script, timing,
 * audio and captions without touching animation code.
 */
export type SoundName = "whoosh" | "pop" | "click" | "typing" | "ding" | "rise" | "blip" | "send" | "impact" | "glitch";

export type SceneSfx = {
  /** Seconds from the start of the scene. */
  at: number;
  sound: SoundName;
  volume?: number;
};

/** A voice in the reel: the narrator, or a character in a conversation. */
export type Speaker = {
  name: string;
  /** Kokoro voice id, e.g. af_heart (US female), am_michael (US male). */
  kokoroVoice: string;
  speed?: number;
  /** Accent colour of the speaker's name tag and bubble. */
  color: string;
  espeakVoice?: string;
};

/** One spoken line in a scene. */
export type DialogueLine = {
  /** Key in `ReelConfig.speakers`; "narrator" uses `ReelConfig.voice`. */
  speaker: string;
  text: string;
  /** Extra silence before this line, in seconds (for a dramatic beat). */
  pauseBefore?: number;
};

export type SceneConfig = {
  /** Unique id; also the key in the reel's scene component registry. */
  id: string;
  /** Story beat, e.g. "Attention-grabbing question". For writers, not shown. */
  beat: string;
  /** Short label shown in the progress indicator. */
  label: string;
  /**
   * Minimum length of the scene in seconds, including the transition into
   * it. A scene grows automatically to fit its spoken lines.
   */
  seconds: number;
  /** Single-narrator scenes: the narration (also the caption source). */
  voiceover?: string;
  /** Conversation scenes: lines spoken in order by different speakers. */
  lines?: DialogueLine[];
  /** Seconds to hold after the last line before the next scene. Default 0.4. */
  holdSeconds?: number;
  /** Optional caption text when it should differ from the narration. */
  caption?: string;
  sfx?: SceneSfx[];
  /** Transition into the NEXT scene. */
  transitionOut?: "fade" | "slide-left" | "slide-up" | "wipe" | "zoom" | "iris" | "whip" | "glitch";
};

export type ReelConfig = {
  id: string;
  /** Remotion composition id (letters, numbers and dashes only). */
  compositionId: string;
  topic: string;
  audience: string;
  /** Target length; the real length comes from the scene durations. */
  targetSeconds: number;
  language: string;
  visualStyle: string;
  transitionFrames: number;
  /** Conversation reels: the characters who speak. */
  speakers?: Record<string, Speaker>;
  /**
   * "burned" draws captions at the bottom of the video. Conversation reels
   * use "off" because the speech bubbles already show the words. The .srt
   * and .vtt files are written either way.
   */
  captions?: "burned" | "off";
  /** Look of the video: a preset from src/config/reelTheme.tsx (default "neon"). */
  theme?: string;
  voice: {
    /** auto = kokoro if installed, else piper, else espeak-ng, else macOS say. */
    engine: "auto" | "kokoro" | "piper" | "espeak-ng" | "say" | "none";
    /** Kokoro voice, e.g. af_heart (US female), af_bella, bf_emma (UK female). */
    kokoroVoice: string;
    /** Kokoro speaking speed, 1 = natural. */
    speed: number;
    espeakVoice: string;
    /** Speaking rate for espeak-ng/say, and for estimating timing before narration exists. */
    wordsPerMinute: number;
    volume: number;
  };
  music: {
    file: string;
    volume: number;
    /** Music level while the narrator speaks, as a share of `volume`. */
    duckTo: number;
  };
  /** Overall level of sound effects (each cue's volume is multiplied by this). */
  sfxVolume: number;
  scenes: SceneConfig[];
};

/** Written by scripts/tts.ts after it generates the narration. */
export type VoiceTimings = {
  engine: string;
  generatedAt: string | null;
  /** Keyed by `<sceneId>-<lineIndex>`, e.g. "hook-0". */
  lines: Record<string, { file: string; durationSec: number; speaker: string }>;
};

export type ReelRenderProps = {
  voiceover: boolean;
  music: boolean;
  captions: boolean;
  soundEffects: boolean;
  /** Story-style scene progress bar with "1/7" at the top. Off by default. */
  progressBar?: boolean;
  /**
   * Keep each scene's content inside the feed safe zone (see config/safeZone.tsx), clear of
   * the side crop on tall phones and the caption and buttons that apps draw over the
   * bottom. The background still fills the frame. On by default.
   */
  safeZone?: boolean;
};
