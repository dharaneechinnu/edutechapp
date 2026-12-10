import React from "react";
import { Composition, Folder } from "remotion";
import { CharacterSheet } from "./gallery/CharacterSheet";
import { VIDEO } from "./config/video";
import { buildTimeline } from "./config/timeline";
import type { ReelRenderProps } from "./config/types";
import { REELS } from "./reels/registry";

const defaults: ReelRenderProps = { voiceover: true, music: true, captions: true, soundEffects: true, progressBar: false, safeZone: true };

/** Every reel in src/reels/registry.ts becomes a composition. */
export const RemotionRoot: React.FC = () => (
  <Folder name="Reels">
    {REELS.map(({ reel, voice, Component }) => (
      <Composition
        key={reel.id}
        id={reel.compositionId}
        component={Component}
        durationInFrames={buildTimeline(reel, voice).durationInFrames}
        fps={VIDEO.fps}
        width={VIDEO.width}
        height={VIDEO.height}
        defaultProps={defaults}
      />
    ))}
    <Folder name="Gallery">
      <Composition id="CharacterSheet" component={CharacterSheet} durationInFrames={90} fps={VIDEO.fps} width={VIDEO.width} height={VIDEO.height} />
    </Folder>
  </Folder>
);
