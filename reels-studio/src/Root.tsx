import React from "react";
import { Composition, Folder } from "remotion";
import { CharacterSheet } from "./gallery/CharacterSheet";
import { VIDEO } from "./config/video";
import { buildTimeline } from "./config/timeline";
import type { ReelRenderProps } from "./config/types";
import { NPlusOneQuery, reel as nPlusOneReel, voice as nPlusOneVoice } from "./reels/n-plus-one/NPlusOneQuery";
import { HowChatGPTWorks, reel as chatgptReel, voice as chatgptVoice } from "./reels/how-chatgpt-works/HowChatGPTWorks";

const defaults: ReelRenderProps = { voiceover: true, music: true, captions: true, soundEffects: true, progressBar: false };

/** Every reel is registered here. Add new reels as new <Composition>s. */
export const RemotionRoot: React.FC = () => (
  <Folder name="Reels">
    <Composition
      id={chatgptReel.compositionId}
      component={HowChatGPTWorks}
      durationInFrames={buildTimeline(chatgptReel, chatgptVoice).durationInFrames}
      fps={VIDEO.fps}
      width={VIDEO.width}
      height={VIDEO.height}
      defaultProps={defaults}
    />
    <Composition
      id={nPlusOneReel.compositionId}
      component={NPlusOneQuery}
      durationInFrames={buildTimeline(nPlusOneReel, nPlusOneVoice).durationInFrames}
      fps={VIDEO.fps}
      width={VIDEO.width}
      height={VIDEO.height}
      defaultProps={defaults}
    />
    <Folder name="Gallery">
      <Composition id="CharacterSheet" component={CharacterSheet} durationInFrames={90} fps={VIDEO.fps} width={VIDEO.width} height={VIDEO.height} />
    </Folder>
  </Folder>
);
