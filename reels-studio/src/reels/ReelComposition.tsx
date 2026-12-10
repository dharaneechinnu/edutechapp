import React from "react";
import { AbsoluteFill } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { presentationFor } from "../animations/transitions";
import { ReelAudio } from "../audio/ReelAudio";
import { Captions, ProgressIndicator } from "../components";
import { buildTimeline } from "../config/timeline";
import type { ReelConfig, ReelRenderProps, VoiceTimings } from "../config/types";
import { colors } from "../config/theme";
import { ensureFonts } from "../config/fonts";
import { buildCaptions } from "../subtitles/captions";
import { SceneProvider } from "./SceneContext";

ensureFonts();

/**
 * Generic reel shell used by every reel: plays the scenes with
 * transitions between them, then lays the progress bar, captions and
 * audio over the top. Each scene has its own local timeline.
 */
export const ReelComposition: React.FC<{
  reel: ReelConfig;
  voice: VoiceTimings;
  scenes: Record<string, React.FC>;
  options: ReelRenderProps;
}> = ({ reel, voice, scenes, options }) => {
  const timeline = buildTimeline(reel, voice);
  const cues = buildCaptions(reel, voice);
  return (
    <AbsoluteFill style={{ background: colors.bg }}>
      <TransitionSeries>
        {reel.scenes.map((scene, i) => {
          const Scene = scenes[scene.id];
          if (!Scene) throw new Error(`No component registered for scene "${scene.id}"`);
          const items = [
            <TransitionSeries.Sequence key={scene.id} durationInFrames={timeline.scenes[i].durationInFrames} name={`${i + 1}. ${scene.label}`}>
              <SceneProvider
                lines={timeline.scenes[i].lines.map((l) => ({ ...l, from: l.from - timeline.scenes[i].from }))}
                durationInFrames={timeline.scenes[i].durationInFrames}
                speakers={reel.speakers ?? {}}
                sfx={{ enabled: options.soundEffects, volume: reel.sfxVolume }}
              >
                <Scene />
              </SceneProvider>
            </TransitionSeries.Sequence>,
          ];
          if (i < reel.scenes.length - 1) {
            items.push(
              <TransitionSeries.Transition
                key={`${scene.id}-out`}
                timing={linearTiming({ durationInFrames: reel.transitionFrames })}
                presentation={presentationFor(scene.transitionOut)}
              />,
            );
          }
          return items;
        })}
      </TransitionSeries>

      {options.progressBar ? <ProgressIndicator scenes={timeline.scenes} labels={reel.scenes.map((s) => s.label)} /> : null}
      {options.captions && reel.captions !== "off" ? <Captions cues={cues} /> : null}
      <ReelAudio reel={reel} timeline={timeline.scenes} voice={voice} options={options} />
    </AbsoluteFill>
  );
};
