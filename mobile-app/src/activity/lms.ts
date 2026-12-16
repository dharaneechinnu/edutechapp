import type { LangText } from '@/data/content';
import { font, type Palette } from '@/theme/tokens';

/** Messages a custom bundle sends through LMSBridge (see backend/bundles/lms.js). */
export type LmsMessage =
  | { type: 'ready' }
  | { type: 'submit'; rawScore: number; status: 'completed' | 'expired' | 'abandoned' }
  | { type: 'updateProgress'; current: number; total: number }
  | { type: 'updateScore'; score: number }
  | { type: 'saveState'; state: unknown }
  | { type: 'playSound'; sound: string }
  | { type: 'haptic'; hapticType: string }
  | { type: 'exitReview' }
  | { type: 'error'; text: string };

const num = (v: unknown, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number(v) || 0));

/** Parse and check a message; anything else from the page is ignored. */
export function readLms(raw: unknown): LmsMessage | null {
  if (typeof raw !== 'string' || raw.length > 20000) return null;
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || m.source !== 'lms') return null;
  switch (m.type) {
    case 'ready':
    case 'exitReview':
      return { type: m.type };
    case 'submit': {
      const r = (m.result ?? {}) as Record<string, unknown>;
      const status = r.status === 'expired' || r.status === 'abandoned' ? r.status : 'completed';
      // 0-100, or a points game's own score; the activity screen caps it at the game's max.
      return { type: 'submit', rawScore: Math.round(num(r.rawScore, 0, 1_000_000)), status };
    }
    case 'updateProgress':
      return { type: 'updateProgress', current: num(m.current, 0, 10000), total: num(m.total, 0, 10000) };
    case 'updateScore':
      return { type: 'updateScore', score: num(m.score, 0, 100000) };
    case 'saveState':
      return { type: 'saveState', state: m.state };
    case 'playSound':
    case 'haptic':
      return m.type === 'playSound' ? { type: 'playSound', sound: String(m.sound ?? '') } : { type: 'haptic', hapticType: String(m.hapticType ?? '') };
    case 'error':
      return { type: 'error', text: String(m.text ?? '').slice(0, 300) };
    default:
      return null;
  }
}

/** Bundle text, then activity text, in the learner's language; English fills any gap. Same as the CMS preview. */
export function mergeText(lang: string, ...layers: (LangText | undefined)[]) {
  const out: Record<string, string> = {};
  for (const l of layers) Object.assign(out, l?.en ?? {}, l?.[lang] ?? {});
  return out;
}

/** The theme tokens a bundle reads from lms:init, from the app's own palette. */
export function lmsTheme(c: Palette, dark: boolean, green: string) {
  return {
    dark,
    colors: {
      primary: dark ? c.primaryText : green,
      primaryLight: c.greenSoft,
      correctGreen: dark ? c.greenText : green,
      incorrectRed: c.danger,
      white: c.surface,
      black: c.text,
      background: c.bg,
      text: c.text,
      textSecondary: c.muted,
      surface: c.surface,
      border: c.line,
      buttonRadius: 12,
    },
    typography: {
      h1: { size: 26, weight: '800' },
      h2: { size: 21, weight: '700' },
      h3: { size: 17, weight: '600' },
      body: { size: 16, weight: '400' },
      small: { size: 13, weight: '400' },
      // The page can't load the app's font files; it gets the family name and falls back to the system font.
      fontFamily: `${font.regular}, Mukta Malar, Noto Sans Tamil, system-ui, sans-serif`,
    },
    spacing: { xs: 2, sm: 4, md: 8, lg: 12, xl: 16, xl3: 24 },
    scale: 1,
  };
}
