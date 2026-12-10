import type { ReelConfig, VoiceTimings } from "../config/types";
import { buildTimeline } from "../config/timeline";
import { VIDEO } from "../config/video";

export type CaptionWord = { text: string; from: number; to: number };
export type CaptionCue = {
  sceneId: string;
  speaker: string;
  from: number;
  to: number;
  text: string;
  words: CaptionWord[];
};

const MAX_WORDS = 5;
const MAX_CHARS = 28;
/** A lone last word may join the line before it, up to this length. */
const MAX_MERGED_CHARS = 34;

/** Split narration into short, readable caption lines. */
export const chunkText = (text: string): string[][] => {
  const words = text.trim().split(/\s+/);
  const chunks: string[][] = [];
  let current: string[] = [];
  for (const word of words) {
    const length = [...current, word].join(" ").length;
    if (current.length > 0 && (current.length >= MAX_WORDS || length > MAX_CHARS)) {
      chunks.push(current);
      current = [];
    }
    current.push(word);
    if (/[.!?:]$/.test(word) || (/,$/.test(word) && current.length >= 2)) {
      chunks.push(current);
      current = [];
    }
  }
  if (current.length) chunks.push(current);
  // Avoid orphans such as "work?" alone on screen.
  return chunks.reduce<string[][]>((acc, chunk) => {
    const prev = acc[acc.length - 1];
    if (prev && chunk.length === 1 && !/[.!?:,]$/.test(prev[prev.length - 1]) && [...prev, ...chunk].join(" ").length <= MAX_MERGED_CHARS) {
      prev.push(...chunk);
    } else {
      acc.push(chunk);
    }
    return acc;
  }, []);
};

/** A word's share of speaking time: its length plus a pause after punctuation. */
const weight = (word: string) => word.replace(/[^\w']/g, "").length + 2 + (/[.!?]$/.test(word) ? 5 : /[,:;]$/.test(word) ? 3 : 0);

/**
 * Captions are timed to the voice. With no word-level timestamps from the
 * TTS engine, each word gets a share of its line's measured length.
 */
export const buildCaptions = (reel: ReelConfig, voice?: VoiceTimings): CaptionCue[] => {
  const { scenes } = buildTimeline(reel, voice);
  const cues: CaptionCue[] = [];
  scenes.forEach((timing, i) => {
    const scene = reel.scenes[i];
    timing.lines.forEach((line, l) => {
      const text = (!scene.lines && scene.caption) || line.text;
      const chunks = chunkText(text);
      const total = chunks.flat().reduce((sum, w) => sum + weight(w), 0);
      const perUnit = line.frames / total;
      let cursor = line.from;
      const nextLine = timing.lines[l + 1] ?? scenes[i + 1]?.lines[0];
      const sceneEnd = timing.from + timing.durationInFrames;
      chunks.forEach((chunk, c) => {
        const words: CaptionWord[] = chunk.map((w) => {
          const from = Math.round(cursor);
          cursor += weight(w) * perUnit;
          return { text: w, from, to: Math.round(cursor) };
        });
        const last = words[words.length - 1].to;
        const to = c === chunks.length - 1 ? Math.min(last + Math.round(VIDEO.fps * 0.5), nextLine ? nextLine.from - 2 : sceneEnd) : last;
        cues.push({ sceneId: scene.id, speaker: line.speaker, from: words[0].from, to, text: chunk.join(" "), words });
      });
    });
  });
  return cues;
};

/** Word timings for one line, for speech bubbles that reveal words as they are spoken. */
export const lineWords = (text: string, from: number, frames: number): CaptionWord[] => {
  const words = text.trim().split(/\s+/);
  const total = words.reduce((sum, w) => sum + weight(w), 0);
  let cursor = from;
  return words.map((w) => {
    const start = Math.round(cursor);
    cursor += (weight(w) / total) * frames;
    return { text: w, from: start, to: Math.round(cursor) };
  });
};

const pad = (n: number, size = 2) => String(n).padStart(size, "0");
const timestamp = (frame: number, sep: "," | ".") => {
  const ms = Math.round((frame / VIDEO.fps) * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms % 1000, 3)}`;
};

/** Optional speaker label in front of each subtitle, e.g. "Arjun". */
type Label = (speaker: string) => string | undefined;
const withLabel = (c: CaptionCue, label?: Label) => {
  const name = label?.(c.speaker);
  return name ? `${name}: ${c.text}` : c.text;
};

export const toSrt = (cues: CaptionCue[], label?: Label) =>
  cues.map((c, i) => `${i + 1}\n${timestamp(c.from, ",")} --> ${timestamp(c.to, ",")}\n${withLabel(c, label)}\n`).join("\n");

export const toVtt = (cues: CaptionCue[], label?: Label) =>
  "WEBVTT\n\n" + cues.map((c) => `${timestamp(c.from, ".")} --> ${timestamp(c.to, ".")}\n${withLabel(c, label)}\n`).join("\n");
