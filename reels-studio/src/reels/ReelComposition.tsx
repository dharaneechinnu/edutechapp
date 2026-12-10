import React from "react";
import { AbsoluteFill } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { presentationFor } from "../animations/transitions";
import { ReelAudio } from "../audio/ReelAudio";
import { Captions, ProgressIndicator } from "../components";
import { buildTimeline } from "../config/timeline";
import type { ReelConfig, ReelRenderProps, VoiceTimings } from "../config/types";
import { THEMES, ReelThemeProvider } from "../config/reelTheme";
import { colors } from "../config/theme";
import { ensureFonts } from "../config/fonts";
import { buildCaptions } from "../subtitles/captions";
import { SceneProvider } from "./SceneContext";
import { FEED_SAFE_ZONE, SafeZoneFrame } from "../config/safeZone";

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
  const zone = options.safeZone === false ? { scale: 1, top: 0 } : FEED_SAFE_ZONE;
  const theme = THEMES[reel.theme ?? "neon"] ?? THEMES.neon;
  // Name tags and bubbles follow the theme's character colours.
  const speakers = Object.fromEntries(
    Object.entries(reel.speakers ?? {}).map(([id, sp]) => [id, { ...sp, color: id === "arjun" ? theme.arjun.tag : id === "tokki" ? theme.tokki.tag : sp.color }]),
  );
  return (
    <ReelThemeProvider theme={reel.theme}>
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
                  speakers={speakers}
                  sfx={{ enabled: options.soundEffects, volume: reel.sfxVolume }}
                >
                  <SafeZoneFrame zone={zone}>
                    <Scene />
                  </SafeZoneFrame>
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
        {options.captions && reel.captions !== "off" ? (
          // In the safe zone the band sits at about 60-65% of the height, clear of the app's caption and buttons.
          zone.scale === 1 ? <Captions cues={cues} /> : <Captions cues={cues} bottom={680} inset={130} fontSize={46} />
        ) : null}
        <ReelAudio reel={reel} timeline={timeline.scenes} voice={voice} options={options} />
      </AbsoluteFill>
    </ReelThemeProvider>
  );
};
