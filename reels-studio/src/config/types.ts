/**
 * The content structure of one reel. A reel is written as JSON
 * (src/reels/<id>/reel.json) so writers can change the script, timing,
 * audio and captions without touching animation code.
 */
export type SoundName = "whoosh" | "pop" | "click" | "typing" | "ding" | "rise" | "blip" | "send";

export type SceneSfx = {
  /** Seconds from the start of the scene. */
  at: number;
  sound: SoundName;
  volume?: number;
};

export type SceneConfig = {
  /** Unique id; also the key in the reel's scene component registry. */
  id: string;
  /** Story beat, e.g. "Attention-grabbing question". For writers, not shown. */
  beat: string;
  /** Short label shown in the progress indicator. */
  label: string;
  /** Length of the scene in seconds, including the transition into it. */
  seconds: number;
  /** Narration for this scene; also the source of the captions. */
  voiceover: string;
  /** Optional caption text when it should differ from the narration. */
  caption?: string;
  sfx?: SceneSfx[];
  /** Transition into the NEXT scene. */
  transitionOut?: "fade" | "slide-left" | "slide-up" | "wipe" | "zoom" | "iris";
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
  scenes: Record<string, { file: string; durationSec: number }>;
};

export type ReelRenderProps = {
  voiceover: boolean;
  music: boolean;
  captions: boolean;
  soundEffects: boolean;
  /** Story-style scene progress bar with "1/7" at the top. Off by default. */
  progressBar?: boolean;
};
