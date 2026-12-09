import type { ReelConfig, VoiceTimings } from "../config/types";
import { buildTimeline } from "../config/timeline";
import { VIDEO } from "../config/video";

export type CaptionWord = { text: string; from: number; to: number };
export type CaptionCue = {
  sceneId: string;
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
 * Captions are timed to the narration. With no word-level timestamps from
 * the TTS engine, each word gets a share of the measured narration length.
 */
export const buildCaptions = (reel: ReelConfig, voice?: VoiceTimings): CaptionCue[] => {
  const { scenes } = buildTimeline(reel, voice);
  const cues: CaptionCue[] = [];
  scenes.forEach((timing, i) => {
    const scene = reel.scenes[i];
    const text = scene.caption ?? scene.voiceover;
    const chunks = chunkText(text);
    const all = chunks.flat();
    const total = all.reduce((sum, w) => sum + weight(w), 0);
    const perUnit = timing.voiceFrames / total;
    let cursor = timing.voiceFrom;
    chunks.forEach((chunk, c) => {
      const words: CaptionWord[] = chunk.map((w) => {
        const from = Math.round(cursor);
        cursor += weight(w) * perUnit;
        return { text: w, from, to: Math.round(cursor) };
      });
      const isLast = c === chunks.length - 1;
      const next = scenes[i + 1];
      const sceneEnd = timing.from + timing.durationInFrames;
      const to = isLast
        ? Math.min(words[words.length - 1].to + Math.round(VIDEO.fps * 0.5), next ? next.voiceFrom - 2 : sceneEnd)
        : words[words.length - 1].to;
      cues.push({ sceneId: scene.id, from: words[0].from, to, text: chunk.join(" "), words });
    });
  });
  return cues;
};

const pad = (n: number, size = 2) => String(n).padStart(size, "0");
const timestamp = (frame: number, sep: "," | ".") => {
  const ms = Math.round((frame / VIDEO.fps) * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms % 1000, 3)}`;
};

export const toSrt = (cues: CaptionCue[]) =>
  cues.map((c, i) => `${i + 1}\n${timestamp(c.from, ",")} --> ${timestamp(c.to, ",")}\n${c.text}\n`).join("\n");

export const toVtt = (cues: CaptionCue[]) =>
  "WEBVTT\n\n" + cues.map((c) => `${timestamp(c.from, ".")} --> ${timestamp(c.to, ".")}\n${c.text}\n`).join("\n");
