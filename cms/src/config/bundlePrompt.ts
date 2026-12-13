import type { BundleManifest } from '../api/client'

/**
 * A prompt staff copy into any AI tool (Claude, ChatGPT, Gemini) to write the content of a custom-bundle activity.
 */

export const LEVELS = ['Class 3–5', 'Class 6–8', 'Class 9–10', 'Class 11–12', 'College', 'Competitive exam coaching', 'Adult learners'] as const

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
