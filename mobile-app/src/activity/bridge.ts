import type React from 'react';

/** Messages an interactive activity sends through Curiomate.* (see backend/bundles/sdk.js). */
export type ActivityMessage =
  | { type: 'ready' }
  | { type: 'progress'; value: number }
  | { type: 'complete'; score: number; total: number; seconds: number }
  | { type: 'close' }
  | { type: 'error' | 'log'; text: string };

/** Parse and check a message; anything else from the page is ignored. */
export function readMessage(raw: unknown): ActivityMessage | null {
  if (typeof raw !== 'string' || raw.length > 4000) return null;
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || m.source !== 'curiomate') return null;
  const num = (v: unknown, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)));
  switch (m.type) {
    case 'ready':
    case 'close':
      return { type: m.type };
    case 'progress':
      return { type: 'progress', value: Math.min(1, Math.max(0, Number(m.value) || 0)) };
    case 'complete': {
      const total = num(m.total, 1, 1000);
      return { type: 'complete', total, score: num(m.score, 0, total), seconds: num(m.seconds, 0, 86400) };
    }
    case 'error':
    case 'log':
      return { type: m.type, text: String(m.text ?? '').slice(0, 300) };
    default:
      return null;
  }
}

/** Lets the screen talk to the page: custom bundles get lms:init and lifecycle events this way. */
export type FrameHandle = { send: (msg: Record<string, unknown>) => void };

export type FrameProps<M = ActivityMessage> = {
  url: string;
  /** Learner name, language and theme for Curiomate.user / Curiomate.theme. */
  config: { name: string; language: string; theme: 'light' | 'dark' };
  onMessage: (m: M) => void;
  onLoaded: () => void;
  onFailed: () => void;
  /** Reads a raw message from the page; Interactive activities use readMessage. */
  parse?: (raw: unknown) => M | null;
  handle?: React.RefObject<FrameHandle | null>;
};
