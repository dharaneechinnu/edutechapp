import React from "react";
import { Html5Audio, interpolate, Sequence, staticFile, useVideoConfig } from "remotion";
import type { ReelConfig, ReelRenderProps, VoiceTimings } from "../config/types";
import type { SceneTiming } from "../config/timeline";
import { sfxFile, voiceFile } from "./sounds";

/**
 * Every sound in a reel: background music (ducked under the narration),
 * one narration clip per scene, and per-scene sound effects.
 */
export const ReelAudio: React.FC<{
  reel: ReelConfig;
  timeline: SceneTiming[];
  voice: VoiceTimings;
  options: ReelRenderProps;
}> = ({ reel, timeline, voice, options }) => {
  const { durationInFrames, fps } = useVideoConfig();
  const hasVoice = options.voiceover && Object.keys(voice.scenes).length > 0;

  const isSpeaking = (f: number) => hasVoice && timeline.some((t) => f >= t.voiceFrom && f < t.voiceFrom + t.voiceFrames);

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
            const duck = isSpeaking(f) ? 0.55 : 1;
            return reel.music.volume * fade * duck;
          }}
        />
      ) : null}

      {hasVoice
        ? timeline.map((t) =>
            voice.scenes[t.id] ? (
              <Sequence key={`vo-${t.id}`} from={t.voiceFrom} durationInFrames={t.voiceFrames + fps} name={`Voice: ${t.id}`}>
                <Html5Audio src={voiceFile(reel.id, t.id)} volume={reel.voice.volume} />
              </Sequence>
            ) : null,
          )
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
                <Html5Audio src={sfxFile(fx.sound)} volume={fx.volume ?? 0.5} />
              </Sequence>
            )),
          )
        : null}
    </>
  );
};
