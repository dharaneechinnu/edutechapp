import React from "react";
import { Html5Audio, interpolate, Sequence, staticFile, useVideoConfig } from "remotion";
import type { ReelConfig, ReelRenderProps, VoiceTimings } from "../config/types";
import type { SceneTiming } from "../config/timeline";
import { sfxFile, voiceFile } from "./sounds";

/**
 * Every sound in a reel: background music (ducked smoothly under speech),
 * one voice clip per spoken line, and per-scene sound effects.
 */
export const ReelAudio: React.FC<{
  reel: ReelConfig;
  timeline: SceneTiming[];
  voice: VoiceTimings;
  options: ReelRenderProps;
}> = ({ reel, timeline, voice, options }) => {
  const { durationInFrames, fps } = useVideoConfig();
  const lines = timeline.flatMap((s) => s.lines).filter((l) => voice.lines?.[l.key]);
  const hasVoice = options.voiceover && lines.length > 0;

  // 0..1 how much to duck the music: ramps down before each line and back up
  // after, so the music never jumps in level.
  const duck = (f: number) =>
    hasVoice
      ? Math.max(
          0,
          ...lines.map((l) =>
            interpolate(f, [l.from - 8, l.from, l.from + l.frames, l.from + l.frames + 15], [0, 1, 1, 0], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
          ),
        )
      : 0;

  return (
    <>
      {options.music ? (
        <Html5Audio
          src={staticFile(reel.music.file)}
          loop
          volume={(f) => {
            const fade = interpolate(f, [0, fps, durationInFrames - fps * 1.5, durationInFrames], [0, 1, 1, 0], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });
            const level = interpolate(duck(f), [0, 1], [1, reel.music.duckTo]);
            return reel.music.volume * fade * level;
          }}
        />
      ) : null}

      {hasVoice
        ? lines.map((l) => (
            <Sequence key={`vo-${l.key}`} from={l.from} durationInFrames={l.frames + fps} name={`Voice: ${l.key} (${l.speaker})`}>
              <Html5Audio src={voiceFile(reel.id, l.key)} volume={reel.voice.volume} />
            </Sequence>
          ))
        : null}

      {options.soundEffects
        ? reel.scenes.flatMap((scene, i) =>
            (scene.sfx ?? []).map((fx, j) => (
              <Sequence
                key={`sfx-${scene.id}-${j}`}
                from={timeline[i].from + Math.round(fx.at * fps)}
                durationInFrames={fps * 3}
                name={`SFX: ${fx.sound}`}
              >
                <Html5Audio src={sfxFile(fx.sound)} volume={(fx.volume ?? 0.5) * reel.sfxVolume} />
              </Sequence>
            )),
          )
        : null}
    </>
  );
};
