import React, { createContext, useContext } from "react";
import { Html5Audio, Sequence, useCurrentFrame } from "remotion";
import { sfxFile } from "../audio/sounds";
import type { SoundName } from "../config/types";
import type { LineTiming } from "../config/timeline";
import type { Speaker } from "../config/types";

/** A spoken line with `from` relative to the start of its scene. */
export type SceneLine = LineTiming;

type SceneInfo = {
  lines: SceneLine[];
  durationInFrames: number;
  speakers: Record<string, Speaker>;
  /** Sound effects on/off and their overall level (from the render props and reel). */
  sfx: { enabled: boolean; volume: number };
};

const Ctx = createContext<SceneInfo>({ lines: [], durationInFrames: 0, speakers: {}, sfx: { enabled: true, volume: 0.5 } });

export const SceneProvider: React.FC<SceneInfo & { children: React.ReactNode }> = ({ children, ...info }) => (
  <Ctx.Provider value={info}>{children}</Ctx.Provider>
);

/**
 * Inside a scene: its spoken lines with scene-local frames, so animation can
 * follow the conversation (react when a line starts, move mouths while a
 * character speaks).
 */
export const useScene = () => {
  const info = useContext(Ctx);
  const frame = useCurrentFrame();
  const line = (i: number) => info.lines[i] ?? { key: "", index: i, speaker: "", text: "", from: 1e9, frames: 0 };
  /** Is `speaker` talking right now? */
  const isSpeaking = (speaker: string) => info.lines.some((l) => l.speaker === speaker && frame >= l.from && frame < l.from + l.frames);
  /** The latest line that has started (or undefined before the first one). */
  const current = [...info.lines].reverse().find((l) => frame >= l.from);
  return { ...info, frame, line, isSpeaking, current };
};

/**
 * A sound effect placed in scene time, so it can follow the dialogue,
 * e.g. <Sfx at={line(1).from} sound="impact" />.
 */
export const Sfx: React.FC<{ at: number; sound: SoundName; volume?: number }> = ({ at, sound, volume = 0.5 }) => {
  const { sfx } = useContext(Ctx);
  if (!sfx.enabled || !Number.isFinite(at)) return null;
  return (
    <Sequence from={Math.round(at)} durationInFrames={90} name={`SFX: ${sound}`} layout="none">
      <Html5Audio src={sfxFile(sound)} volume={volume * sfx.volume} />
    </Sequence>
  );
};
