# Reels Studio

Animated tech explainer reels made in code with **React + TypeScript + Remotion**. No paid video or voice APIs: every frame is SVG/CSS animation, the music and sound effects are synthesised by a script, and the narration uses a local text-to-speech engine.

Every reel is **9:16, 1080 × 1920, 30 fps, MP4 (H.264 + AAC)**, with burned-in captions and `.srt`/`.vtt` sidecar files.

Reels:

| Reel | Composition | Style |
| --- | --- | --- |
| How ChatGPT Actually Works | `HowChatGPTWorks` | Narrated explainer, 45 s |
| Why is my page slow? The N+1 query problem | `NPlusOneQuery` | Conversation between Arjun (developer) and Tokki (AI), 59 s |
| RAG: how AI answers from your own documents | `RagExplained` | Conversation, 51 s |
| What happens when you type a URL | `WhatHappensUrl` | Conversation, 52 s |
| What is an API? (restaurant analogy) | `HowApisWork` | Conversation, 52 s |
| Git: commits, branches, merges | `GitBasics` | Conversation, 45 s |
| How AI image generators work (diffusion) | `AiImageDiffusion` | Conversation, 47 s |
| SQL vs NoSQL | `SqlVsNoSql` | Conversation, 54 s |
| Big O notation | `BigONotation` | Conversation, 43 s |
| How websites store passwords | `PasswordHashing` | Conversation, 46 s |

`CharacterSheet` (in the Gallery folder of the Studio) shows every character expression.

## Quick start

Needs Node 20+, Python 3.10+ and FFmpeg (`ffmpeg`, `ffprobe`).

```bash
cd reels-studio
npm install
```

```bash
npm run setup:voice     # once: installs the Kokoro neural voice (~350 MB of model files)
```

```bash
npm run studio          # live preview at http://localhost:3000, scrub the timeline, toggle props
```

```bash
npm run build:reel      # narration → subtitles → MP4
```

Output goes to `out/`:

| File | What it is |
| --- | --- |
| `how-chatgpt-works.mp4` | The final reel |
| `how-chatgpt-works.srt` / `.vtt` | Subtitles for upload or players |
| `how-chatgpt-works.voiceover.md` | Voiceover script with scene and voice timestamps |

## Commands

| Command | Does |
| --- | --- |
| `npm run studio` | Remotion Studio preview |
| `npm run render` | Render the MP4 and subtitles. Flags: `--progress-bar` (adds the top scene bar, off by default), `--no-captions`, `--no-music`, `--no-voice`, `--no-sfx`, `--reel <id>` |
| `npm run still` | One PNG per scene in `out/stills/` |
| `npm run preview:sheet` | Contact sheet of frames (`-- --every 15 --from 0 --to 300`) in `out/<reel>-sheet.png` |
| `npm run setup:voice` | Install the Kokoro voice model into `~/.cache/reels-studio/kokoro` (or `$KOKORO_DIR`) |
| `npm run audio:voice` | Generate narration with local TTS and measure it. Warns if a line is too long for its scene |
| `npm run audio:fx` | Re-synthesise background music and sound effects |
| `npm run subtitles` | Write `.srt`, `.vtt` and the timestamped voiceover script |
| `npm run typecheck` | TypeScript check |

You can also call Remotion directly:

```bash
npx remotion render HowChatGPTWorks out/how-chatgpt-works.mp4
```

### Narration voice

The narrator is **Kokoro** ([kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx), Apache-2.0): a free neural voice that runs offline on the CPU. The default is `af_heart`, a warm, professional American female voice. Change it in `reel.json` → `voice.kokoroVoice` and `voice.speed`, then run `npm run audio:voice`.

Other female voices: `af_bella`, `af_sarah`, `af_nicole`, `af_aoede`, `af_kore` (US); `bf_emma`, `bf_isabella`, `bf_alice`, `bf_lily` (UK). Male: `am_michael`, `am_adam`, `bm_george`, `bm_lewis`.

Clean-up after speech: silence trimmed, low rumble removed, then two-pass loudness normalisation to −16 LUFS, which keeps the natural dynamics. The music fades down smoothly under each line (`music.duckTo`), and `sfxVolume` sets the overall sound-effect level.

Fallback engines: `TTS_ENGINE=piper|espeak-ng|say npm run audio:voice`. For Piper set `PIPER_MODEL=/path/to/voice.onnx`. To use an installed Chrome instead of the one Remotion downloads, set `REMOTION_BROWSER_EXECUTABLE`.

## How a reel is described

Each reel is a folder in `src/reels/<id>/` with a **`reel.json`** that holds the content, so the script can change without touching animation code:

```jsonc
{
  "topic": "How ChatGPT Actually Works",
  "audience": "Beginners",
  "targetSeconds": 45,
  "language": "en",
  "visualStyle": "Modern animated technology explainer",
  "transitionFrames": 15,
  "voice": { "engine": "auto", "kokoroVoice": "af_heart", "speed": 1.0, "espeakVoice": "en-us+m3", "wordsPerMinute": 172, "volume": 1 },
  "sfxVolume": 0.55,
  "music": { "file": "audio/music/neon-pulse.mp3", "volume": 0.09, "duckTo": 0.35 },
  "scenes": [
    {
      "id": "hook",                       // matches a scene component
      "beat": "Attention-grabbing question",
      "label": "The question",            // shown in the progress bar
      "seconds": 6.4,
      "voiceover": "You ask ChatGPT a question, …",
      "transitionOut": "zoom",            // fade | slide-left | slide-up | wipe | zoom | iris
      "sfx": [{ "at": 0.1, "sound": "whoosh", "volume": 0.45 }]
    }
  ]
}
```

`src/config/timeline.ts` turns this into frame timings. Scene, narration, sound-effect and caption timing all come from that one place. After `npm run audio:voice`, the measured narration lengths in `voice-timings.json` drive caption timing and music ducking.

## Project layout

```
reels-studio/
├── public/
│   ├── audio/music/        synthesised background music
│   ├── audio/sfx/          synthesised sound effects (whoosh, pop, typing, ding, …)
│   ├── audio/<reel>/voice/ narration per scene (generated)
│   └── fonts/              Inter + JetBrains Mono (SIL OFL), loaded offline
├── scripts/                tts, audio synthesis, subtitles, render, contact sheet
└── src/
    ├── config/             video format, theme, fonts, types, timeline
    ├── animations/         spring/interpolate helpers, motion paths, transitions
    ├── components/         reusable animated building blocks (below)
    ├── audio/              music, narration and sound-effect layer
    ├── subtitles/          caption chunking/timing, SRT/VTT export
    └── reels/
        ├── registry.ts             every reel; Root.tsx makes a composition for each
        ├── defineReel.tsx          ties reel.json + voice timings + scene components together
        ├── ReelComposition.tsx     shared shell: scenes + transitions + progress + captions + audio
        ├── shared/                 Stage (Arjun + Tokki + bubbles) and kit (cards, flyers, stamps, recap outro…)
        ├── rag/, url/, api/, …     conversation reels: reel.json, index.tsx, scenes.tsx, data.ts
        └── how-chatgpt-works/
            ├── reel.json           script and timing
            ├── voice-timings.json  measured narration lengths (generated)
            ├── data.ts             on-screen example content
            ├── HowChatGPTWorks.tsx scene registry
            └── scenes/             one component per scene, each with its own timeline
```

### Components

| Component | Use |
| --- | --- |
| `Robot` | SVG robot character: expressions (neutral, happy, excited, surprised, thinking), blinking, talking mouth, waving, arms up, eye direction, hover |
| `SpeechBubble` | Spring pop-in bubble with a tail |
| `Phone`, `ChatBubble`, `ChatInputBar` | Chat app mock-up with typing and a send button |
| `CodeEditor` | Editor window that types code with syntax colours and an active line |
| `TokenChip` | Token text with its ID |
| `NeuralNetwork` | Layers that light up as an activation wave passes |
| `AIBrain` | Glowing AI core with rotating rings |
| `Database` | Database stack with scanning lights |
| `DataPacket` | Glowing packet moving along a motion path (API request/response) |
| `AnimatedArrow` | Self-drawing arrow on any SVG path, with flowing dashes |
| `ProbabilityBars` | Next-token probability bars with a picked winner |
| `Particles`, `FloatingCode`, `Background` | Animated neon backdrop, grid floor, drifting code |
| `KineticTitle`, `StepBadge`, `GlassPanel` | Typography and panels |
| `Camera` | Keyframed zoom/pan/tilt around a scene |
| `ProgressIndicator` | Story-style segment bar with the scene label |
| `Captions` | Burned-in subtitles with a karaoke word highlight |

## Conversation reels

Instead of a single `voiceover`, a scene can have `lines` spoken by different `speakers`, each with their own Kokoro voice and colour:

```jsonc
"speakers": {
  "arjun": { "name": "Arjun", "kokoroVoice": "am_michael", "speed": 1.05, "color": "#FBBF24" },
  "tokki": { "name": "Tokki · AI", "kokoroVoice": "af_heart", "speed": 1.02, "color": "#22D3EE" }
},
"captions": "off",          // the speech bubbles show the words; .srt/.vtt still get "Arjun: …" labels
"scenes": [{
  "id": "code", "seconds": 3,
  "lines": [
    { "speaker": "arjun", "text": "Sure. But the code is tiny." },
    { "speaker": "tokki", "text": "Three lines of code, and fifty-one database queries." },
    { "speaker": "arjun", "text": "Wait. Fifty-one?!", "pauseBefore": 0.15 }
  ]
}]
```

Scenes grow to fit their lines, so `seconds` is only a minimum. Inside a scene, `useScene()` gives each line's timing so the animation follows the conversation:

```tsx
const { frame, line, isSpeaking } = useScene();
<ImpactText text="51?!" at={line(2).from} />
<Sfx at={line(2).from} sound="impact" />
```

`src/reels/shared/` holds what every conversation reel reuses: `Stage` (both characters with their speech bubbles), and in `kit.tsx` `useBeats()` (`at(i, 0.5)` = halfway through line i), `Appear`, `Flyer`, `Card`, `TypeText`, `Stamp`, `Heading`, `Node`, `Wire` and `RecapOutro` (the closing recap with the follow button).

Extra building blocks for this style: `Developer` (cartoon developer with 7 expressions, talking mouth, facepalm and thumbs-up poses), `Dialogue` (speech bubbles with name tags; words light up as they are spoken), `ScreenShake`, `SpeedLines`, `ImpactText`, `Flash`, `RollingCounter`, `Confetti`, `BrowserWindow`, `Spinner`, `ServerIcon`, and the `whip` and `glitch` transitions.

## Themes

Every reel has its own look, picked with `"theme"` in `reel.json`. The presets are in `src/config/reelTheme.tsx`:

| Theme | Reel | Backdrop | Floor / overhead | Arjun's hoodie | Tokki |
| --- | --- | --- | --- | --- | --- |
| `neon` | How ChatGPT works | navy, purple, blue | grid / code | violet | lavender, cyan glow |
| `ember` | N+1 queries | wine red | lines / bokeh | teal | peach, amber glow |
| `forest` | RAG | deep green | dots / bokeh | mustard | mint, green glow |
| `ocean` | Typing a URL | deep sea blue | lines / bokeh | coral | sky blue, cyan glow |
| `diner` | APIs | plum, neon pink | grid / bokeh | teal | pink, pink glow |
| `terminal` | Git | black-green | grid / glyph rain | git orange | graphite, lime glow |
| `cosmos` | AI images | indigo space | none / stars | pink | lilac, magenta glow |
| `steel` | SQL vs NoSQL | slate blue | hex / code | green | ice, sky glow |
| `sunset` | Big O | dark amber | dots / code | blue | gold, amber glow |
| `vault` | Password hashing | black-crimson | hex / glyph rain | charcoal | silver, red glow |

`Background`, `Developer`, `Robot`, the speech-bubble name tags, cards and the recap outro all read the theme, so scenes never hard-code these colours. Add a preset to `THEMES` for a new look.

## Making a new reel

1. Copy a reel folder (e.g. `src/reels/git/` for a conversation, `src/reels/how-chatgpt-works/` for narration) to `src/reels/<new-id>/` and edit `reel.json` (id, compositionId, topic, scenes and their lines).
2. Run `npm run audio:voice -- --reel <new-id>` to generate the voices; it prints each scene's length and warns past 60 s.
3. Write one component per scene (in `scenes.tsx` or a `scenes/` folder), built from `src/components` and `src/reels/shared`. Each scene's frame 0 is its own start; time things to the dialogue with `useBeats()`.
4. Map scene ids to components in the reel's `index.tsx` with `defineReel(...)`, and add it to `src/reels/registry.ts`.
5. Check it with `npm run preview:sheet -- --reel <new-id>`, preview in `npm run studio`, then `npm run render -- --reel <new-id>`.

Keep important content between y = 230 and y = 1560: Reels/Shorts UI covers the top and bottom of the frame.

## Feed safe zone

Reels, Shorts and the Curiomate app all crop the sides of a 9:16 video on tall phones and draw their caption, buttons and tab bar over the bottom of it. So every render keeps each scene's content inside a safe zone (`src/config/safeZone.tsx`):

- Content is drawn at 80% size, in the top-centre: it spans about 6–86% of the height and keeps a 10% margin on each side.
- The background (`Background`, wrapped in `FullBleed`) still fills the whole frame.
- Captions, when a reel has them, sit at about 60–65% of the height, clear of the app's caption and buttons.

Scenes are still written for the full 1080×1920 frame; the composition does the scaling. For a full-frame render, run `npm run render -- --no-safe-zone`.

## In the Curiomate app

All 10 reels are in the app's Reels feed, as 720p copies (about 3–5 MB each):

- **Server:** `backend/seed/content.json` lists them first under `reels`. Their videos are `backend/seed/reels/<id>-en.mp4`. `python manage.py seed_demo` adds them and copies the videos into media.
- **Offline app** (no `EXPO_PUBLIC_API_URL`): `mobile-app/src/data/content.ts` lists them with `video: require('../../assets/reels/<id>.mp4')`, so they play with no server.

After you re-render a reel, refresh both copies:

```bash
ffmpeg -y -i out/<id>.mp4 -vf scale=720:1280:flags=lanczos -c:v libx264 -profile:v main -preset slow -crf 27 -pix_fmt yuv420p -c:a aac -b:a 96k -movflags +faststart ../backend/seed/reels/<id>-en.mp4
cp ../backend/seed/reels/<id>-en.mp4 ../mobile-app/assets/reels/<id>.mp4
```

## Notes

- Token IDs and probabilities in the ChatGPT reel are illustrative, not from a real tokenizer.
- Kokoro gives no word-level timestamps, so the karaoke word highlight is spread across each measured line rather than matched to each word exactly.
- Remotion is free for individuals and small companies; larger companies need a [company licence](https://www.remotion.dev/license).
