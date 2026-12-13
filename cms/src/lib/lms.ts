import type { LangText } from '../api/client'

/**
 * The theme the app hands a custom bundle in lms:init. Mirrors the app's tokens
 * (mobile-app/src/theme/tokens.ts) so the CMS preview looks like the phone.
 */
export function lmsTheme(dark: boolean) {
  const c = dark
    ? { bg: '#0F1214', surface: '#171B1D', text: '#EEF1EE', muted: '#A3AEAA', line: '#343E42', primary: '#5FD1A4', soft: '#0F2A20', danger: '#FF9A8C' }
    : { bg: '#FFFFFF', surface: '#FFFFFF', text: '#14171A', muted: '#4D5955', line: '#C9D3CE', primary: '#0A6B4B', soft: '#E3F1EB', danger: '#B42D22' }
  return {
    dark,
    colors: {
      primary: c.primary,
      primaryLight: c.soft,
      correctGreen: c.primary,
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
      fontFamily: 'Mukta Malar, Noto Sans Tamil, system-ui, sans-serif',
    },
    spacing: { xs: 2, sm: 4, md: 8, lg: 12, xl: 16, xl3: 24 },
    scale: 1,
  }
}

/** Bundle text, then activity text, in the chosen language; English fills any gap. Same as the app. */
export function mergeText(lang: string, ...layers: (LangText | undefined)[]) {
  const out: Record<string, string> = {}
  for (const l of layers) Object.assign(out, l?.en ?? {}, l?.[lang] ?? {})
  return out
}

/** A message a custom bundle sent through LMSBridge, in words for the event list. */
export function describeLms(raw: unknown): { text: string; kind: 'ok' | 'err' | 'info'; type: string } | null {
  if (typeof raw !== 'string' || raw.length > 20000) return null
  let m: { source?: string; type?: string; current?: number; total?: number; score?: number; text?: string; sound?: string; hapticType?: string; result?: { rawScore?: number; status?: string; timeSpentMs?: number } }
  try {
    m = JSON.parse(raw)
  } catch {
    return null
  }
  if (!m || m.source !== 'lms' || typeof m.type !== 'string') return null
  const r = m.result
  const text =
    m.type === 'submit' ? `Finished (${r?.status ?? 'completed'}): ${r?.rawScore ?? 0}/100 in ${Math.round((r?.timeSpentMs ?? 0) / 1000)}s. The app shows the result and gives XP.`
    : m.type === 'ready' ? 'Ready. The app sends lms:init now.'
    : m.type === 'updateProgress' ? `Progress ${m.current}/${m.total}`
    : m.type === 'updateScore' ? `Score ${m.score}`
    : m.type === 'saveState' ? 'Saved its place'
    : m.type === 'playSound' ? `Sound: ${m.sound}`
    : m.type === 'haptic' ? `Vibrate: ${m.hapticType}`
    : m.type === 'exitReview' ? 'Asked to leave review'
    : m.type === 'error' ? `Error: ${m.text}`
    : m.type
  return { text, type: m.type, kind: m.type === 'submit' ? 'ok' : m.type === 'error' ? 'err' : 'info' }
}
