import type { BundleManifest } from '../api/client'

/**
 * Prompts staff copy into any AI tool (Claude, ChatGPT, Gemini) to make custom bundles.
 * The rules follow backend/bundles/manifest.py and lms.js, so what comes back passes the upload check.
 */

export const STYLES = [
  { value: 'quiz', label: 'Quiz (pick one answer)', how: 'a multiple-choice quiz: one question at a time, 3 or 4 options, instant feedback with a short "why"' },
  { value: 'order', label: 'Put in order', how: 'a put-in-order game: shuffled steps the learner taps (or moves with up/down buttons) into the right order' },
  { value: 'match', label: 'Match pairs', how: 'a match-the-pairs game: tap an item on the left, then its partner on the right' },
  { value: 'sort', label: 'Sort into groups', how: 'a sorting game: each card goes into one of 2 to 4 labelled groups by tapping the group' },
  { value: 'cards', label: 'Flashcards', how: 'flashcards: tap to flip, then "I knew it" / "Not yet"; the score is the share marked known' },
  { value: 'fill', label: 'Fill the blank', how: 'fill-the-blank: a sentence with a gap and 3 or 4 word choices' },
  { value: 'truefalse', label: 'True or false sprint', how: 'a true/false sprint: statements one after another, tap True or False' },
  { value: 'other', label: 'Something else (describe it)', how: '' },
] as const

export const LEVELS = ['Class 3–5', 'Class 6–8', 'Class 9–10', 'Class 11–12', 'College', 'Competitive exam coaching', 'Adult learners'] as const

export type BundlePromptInput = {
  topic: string
  subject: string
  level: string
  style: string
  describe: string
  items: number
  languages: { code: string; name: string }[]
  /** On: the topic's content goes in the payload, so the same bundle can be reused for any topic from the CMS. */
  reusable: boolean
}

const kebab = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'my-activity'

export function bundlePrompt(i: BundlePromptInput) {
  const style = STYLES.find((s) => s.value === i.style)
  const how = i.style === 'other' ? i.describe.trim() || 'an interactive learning game' : style?.how
  const langs = i.languages.length ? i.languages : [{ code: 'en', name: 'English' }]
  const langList = langs.map((l) => `${l.name} (${l.code})`).join(', ')
  const id = kebab(i.reusable ? `${i.style === 'other' ? 'activity' : i.style}-game` : `${i.topic}-${i.style}`)
  const extra = i.style !== 'other' && i.describe.trim() ? `\nExtra wishes from the teacher: ${i.describe.trim()}` : ''

  return `You are building an HTML5 learning activity ("custom bundle") for Curiomate, a learning app for school and college students that runs on Android, iOS and the web. Build it exactly to the rules below so it passes the upload check.

## The activity
- Topic: ${i.topic.trim() || '(the teacher will fill this in)'}${i.subject.trim() ? `\n- Subject: ${i.subject.trim()}` : ''}
- Learners: ${i.level}
- Type: ${how}
- Number of items: ${i.items}
- Languages: ${langList}${extra}
- Reading level: short, plain sentences a ${i.level} student understands. Facts must be correct; if unsure, leave the item out.

## Files to give me
Reply with each file in its own code block, with the file name as a heading:
1. manifest.json
2. index.html
3. main.js
4. styles.css
No other files, no images (use emoji or CSS shapes), no build step. I will put them in one folder, zip it and upload it.

## manifest.json
{
  "id": "${id}",
  "version": "1.0.0",
  "entry": "index.html",
  "minPlayerVersion": "1.0.0",
  "name": "<short name>",
  "description": "<one sentence: what the learner does>",
  "tags": ["<2 to 4 words>"],
  "bundleTranslationKeys": [<keys for shared UI words: buttons, feedback, result words>],
  "activityTranslationKeys": [<keys for this activity's own text: title, instructions${i.reusable ? ', and one key per item text' : ''}>],
  "payloadSchema": { "type": "object", "properties": { ... }, "required": [ ... ] },
  "sampleData": { "payload": { ... }, "text": { ${langs.map((l) => `"${l.code}": { ... }`).join(', ')} } }
}
- id: kebab-case. version: MAJOR.MINOR.PATCH (raise it for every new upload).
- Every payloadSchema property has a "title" and a "description" (the CMS shows them to teachers).
${
  i.reusable
    ? `- REUSABLE TEMPLATE: the game must not hard-code the topic. All topic content comes from lms:init:
  - payload holds the structure, the same in every language: e.g. { "items": [ { "id": "i1", "answer": 2 }, ... ] } (numbers, ids, correct-answer indexes, group ids).
  - text holds every word the learner reads, with keys like "item_0_question", "item_0_option_1", "group_0_label". Item text keys are listed in activityTranslationKeys as patterns, and the game reads them by index.
  - sampleData holds the full ${i.items}-item content for the topic above in ${langList}, so the CMS preview plays it.
  - Teachers will later make new activities on other topics by changing only the payload and text in the CMS, so the game must work for 3 to 30 items.`
    : `- The topic's content can live in main.js, but every word the learner reads must still come from text keys (activityTranslationKeys), with sampleData.text holding them in ${langList}.`
}

## Talking to the app (LMSBridge)
The app adds window.LMSBridge before your code runs. Do not define it yourself.
- window.addEventListener("lms:init", e => { const { text, payload, theme, mode, language } = e.detail; ... })
  - lms:init can fire more than once (language switch, theme change). Re-apply text and theme; keep the learner's progress; don't reshuffle.
  - LMSBridge.t("key") returns the text for the current language.
  - theme.dark is true in dark mode; theme.colors has primary, correctGreen, incorrectRed, background, surface, text, textSecondary, border; theme.typography.fontFamily. Set CSS variables from it.
- Call LMSBridge.ready() once, at the end of main.js (after adding listeners).
- LMSBridge.updateProgress(done, total) after each item. LMSBridge.updateScore(percent) when the score changes.
- When finished: LMSBridge.submit({ status: "completed", rawScore: <0-100 percent>, timeSpentMs: <ms>, responses: { ... } }).
  Guard it: if (hasSubmitted) return; hasSubmitted = true; before submit().
- window.addEventListener("lms:reset", ...) clears all state (score, answers, flags) for "Play again"; the app sends lms:init again after it.
- window.addEventListener("lms:timeup", ...) stops play and submits what the learner has done.
- Optional: LMSBridge.playSound("correctAnswer" | "wrongAnswer"), LMSBridge.haptic("notificationSuccess" | "notificationError" | "impactLight"). Never play "endScreen"; the app shows its own result screen.

## Rules (the upload check enforces these)
- No localStorage, sessionStorage or document.cookie (they don't exist in the app's sandbox). Keep state in variables.
- No links to the internet: no CDN scripts, Google Fonts or remote images. Everything inside the four files.
- index.html has <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no"> and loads styles.css and main.js with relative paths.
- body { overscroll-behavior: none; margin: 0; } and the layout fits a 360px-wide phone without sideways scrolling, up to large desktop.
- Light and dark must both read well; use the theme colours, with sensible fallbacks.
- Touch first: buttons at least 48px tall, main actions in the bottom half of the screen. Use taps or touch events, not the HTML5 drag-and-drop API (it doesn't work in phone WebViews); give up/down buttons as a fallback for any dragging.
- Accessible: real <button> elements, visible focus, aria-live for "Correct"/"Not quite" feedback, right/wrong shown with an icon or word, not colour alone, honour prefers-reduced-motion.
- Tamil text runs longer and taller than English: no fixed heights on text, let it wrap.
- Kind feedback: say why an answer is right, never shame. No timers unless the teacher asked.
- Show a short start screen with the title and instructions, then the game, then a small summary before calling submit().

Before answering, check every rule above and fix anything that breaks one.`
}

/** A prompt that writes a new topic's payload and text for a bundle already in the catalog. */
export function contentPrompt(
  manifest: BundleManifest,
  input: { topic: string; level: string; items: number; languages: { code: string; name: string }[] },
) {
  const langs = input.languages.length ? input.languages : [{ code: 'en', name: 'English' }]
  const keys = [...(manifest.activityTranslationKeys ?? [])]
  const sample = manifest.sampleData ?? {}
  return `Write new content for an existing learning game ("${manifest.name}": ${manifest.description ?? ''}).
The game is fixed; only its content changes. Give me ONE JSON object and nothing else:

{ "payload": { ... }, "text": { ${langs.map((l) => `"${l.code}": { ... }`).join(', ')} } }

## New content
- Topic: ${input.topic.trim() || '(the teacher will fill this in)'}
- Learners: ${input.level}
- Number of items: about ${input.items}
- Languages for text: ${langs.map((l) => `${l.name} (${l.code})`).join(', ')}. Every key in every language; same meaning, natural wording.
- Short, plain sentences. Facts must be correct; leave out anything you are unsure of.

## payload must match this JSON Schema
${JSON.stringify(manifest.payloadSchema ?? { type: 'object' }, null, 2)}

## Text keys the game reads
${keys.length ? keys.map((k) => `- ${k}`).join('\n') : '- (none listed: follow the pattern in the sample below)'}

## A working sample to copy the shape from (different topic)
${JSON.stringify({ payload: sample.payload ?? {}, text: sample.text ?? {} }, null, 2)}

Keep the same keys and structure as the sample; number item keys from 0. Check the JSON is valid before answering.`
}
