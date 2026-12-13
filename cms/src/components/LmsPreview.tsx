import { Moon, RotateCcw, Sun, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { LangText } from '../api/client'
import { describeLms, lmsTheme, mergeText } from '../lib/lms'
import { DeviceFrame, OsSwitch } from './DeviceFrame'
import { useDeviceOs } from '../hooks/useDeviceOs'

const SANDBOX = 'allow-scripts allow-forms allow-modals allow-pointer-lock'
type Event = { at: string; text: string; kind: 'ok' | 'err' | 'info' }

/**
 * A custom bundle playing in a phone frame, fed like the app feeds it: lms:init with the merged text,
 * the payload and the theme; again on a language or theme change; lms:reset then lms:init to play again.
 */
export function LmsPreview({
  url,
  bundleText,
  activityText,
  payload,
  languages,
  sampleNote,
  title = 'Activity',
}: {
  url: string | null
  bundleText?: LangText
  activityText?: LangText
  payload: Record<string, unknown>
  languages: { code: string; name: string }[]
  /** Shown above the phone, e.g. "Playing the bundle's sample data". */
  sampleNote?: string
  /** The activity title the app shows above the bundle. */
  title?: string
}) {
  const [os, setOs] = useDeviceOs()
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [lang, setLang] = useState('en')
  const [run, setRun] = useState(0)
  const [ready, setReady] = useState(false)
  const [done, setDone] = useState(false)
  const [events, setEvents] = useState<Event[]>([])
  const frame = useRef<HTMLIFrameElement>(null)

  const send = useCallback((msg: Record<string, unknown>) => {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ source: 'lms-host', ...msg }), '*')
  }, [])
  const init = useCallback(() => {
    send({
      type: 'init',
      detail: {
        activityId: 'preview',
        attemptId: `att_${Date.now()}`,
        language: lang,
        mode: 'learn',
        resumeState: {},
        text: mergeText(lang, bundleText, activityText),
        payload,
        media: {},
        theme: lmsTheme(theme === 'dark'),
      },
    })
  }, [send, lang, bundleText, activityText, payload, theme])
  const initRef = useRef(init)
  useEffect(() => {
    initRef.current = init
  }, [init])

  // Re-send init when the language, theme, text or payload changes, as the app does.
  useEffect(() => {
    if (ready) init()
  }, [ready, init])

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return
      const m = describeLms(e.data)
      if (!m) return
      if (m.type === 'ready') setReady(true)
      if (m.type === 'submit') setDone(true)
      setEvents((x) => [{ at: new Date().toLocaleTimeString(), text: m.text, kind: m.kind }, ...x].slice(0, 40))
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])

  const look = lmsTheme(theme === 'dark').colors
  const bg = look.background
  const fg = look.text
  const line = look.border

  const restart = () => {
    setReady(false)
    setDone(false)
    setEvents([])
    setRun((n) => n + 1)
  }
  const playAgain = () => {
    setDone(false)
    send({ type: 'lms:reset' })
    setTimeout(() => initRef.current(), 100)
  }

  return (
    <div className="bundle-preview">
      <div className="preview-head">
        <h3 className="section-title">Preview</h3>
        <OsSwitch value={os} onChange={setOs} />
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 10, gap: 4 }}>
        {languages.length > 1 ? (
          <select className="select" style={{ width: 120 }} value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Preview language">
            {languages.map((l) => (
              <option key={l.code} value={l.code}>{l.name}</option>
            ))}
          </select>
        ) : null}
        <button type="button" className="icon-btn" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={`Preview in ${theme === 'light' ? 'dark' : 'light'} mode`} title="Light / dark">
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        </button>
        <button type="button" className="icon-btn" onClick={restart} aria-label="Reload the activity" title="Reload">
          <RotateCcw size={16} />
        </button>
      </div>
      <DeviceFrame os={os} dark={theme === 'dark'} background={bg}>
        <div className="app-act-head" style={{ color: fg, ['--app-line' as string]: line }}>
          <span className="x" aria-hidden><X size={15} /></span>
          <span className="grow" style={{ minWidth: 0 }}>
            <b>{title}</b>
            <i />
          </span>
        </div>
        <div className="app-act-body">
          {url ? (
            <iframe key={`${url}${run}`} ref={frame} title="Activity preview" sandbox={SANDBOX} src={url} />
          ) : (
            <div className="phone-empty small" style={{ color: fg }}>Pick a bundle to see it here.</div>
          )}
        </div>
      </DeviceFrame>
      {sampleNote ? <div className="small muted preview-note">{sampleNote}</div> : null}
      {done ? (
        <button type="button" className="btn outline sm" style={{ marginTop: 8 }} onClick={playAgain}>
          Play again (sends lms:reset)
        </button>
      ) : null}
      <div className="events" aria-live="polite">
        <div className="small muted" style={{ fontWeight: 600 }}>What the activity tells the app</div>
        {events.length ? (
          events.map((e, i) => (
            <div key={i} className={`event ${e.kind}`}>
              <span className="mono">{e.at}</span> {e.text}
            </div>
          ))
        ) : (
          <div className="small muted">Nothing yet. Play it above.</div>
        )}
      </div>
    </div>
  )
}

/** Text fields for a list of keys, one tab per language; English is required, others fall back to it. */
export function TextKeys({
  keys,
  value,
  onChange,
  languages,
  placeholders,
  readOnly,
}: {
  keys: string[]
  value: LangText
  onChange: (v: LangText) => void
  languages: { code: string; name: string }[]
  /** Shown faintly when a field is empty, e.g. the bundle's own text or sample. */
  placeholders?: LangText
  readOnly?: boolean
}) {
  const [lang, setLang] = useState('en')
  const set = (k: string, v: string) => onChange({ ...value, [lang]: { ...(value[lang] ?? {}), [k]: v } })
  if (!keys.length) return <div className="small muted">This bundle declares no text keys.</div>
  return (
    <div className="stack" style={{ gap: 10 }}>
      {languages.length > 1 ? (
        <div className="row" role="tablist" aria-label="Language" style={{ gap: 4, flexWrap: 'wrap' }}>
          {languages.map((l) => {
            const filled = keys.filter((k) => value[l.code]?.[k]?.trim()).length
            return (
              <button key={l.code} type="button" role="tab" aria-selected={lang === l.code} className={`btn sm ${lang === l.code ? '' : 'ghost'}`} onClick={() => setLang(l.code)}>
                {l.name} <span className="small">{filled}/{keys.length}</span>
              </button>
            )
          })}
        </div>
      ) : null}
      {keys.map((k) => (
        <Row key={k} label={k}>
          <textarea
            className="input"
            rows={1}
            value={value[lang]?.[k] ?? ''}
            readOnly={readOnly}
            placeholder={placeholders?.[lang]?.[k] ?? (lang !== 'en' ? value.en?.[k] ?? placeholders?.en?.[k] : '') ?? ''}
            onChange={(e) => set(k, e.target.value)}
            aria-label={`${k} (${lang})`}
          />
        </Row>
      ))}
      {lang !== 'en' ? <div className="small muted">Empty fields show the English text in the app.</div> : null}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="stack" style={{ gap: 4 }}>
      <span className="small mono">{label}</span>
      {children}
    </label>
  )
}
