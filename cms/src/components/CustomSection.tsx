import { Copy, ExternalLink, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { BundleScoring, CustomBundle, CustomData, LangText } from '../api/client'
import { LEVELS, contentPrompt } from '../config/bundlePrompt'
import { useData } from '../hooks/useData'
import { useLangs } from '../hooks/useLangs'
import { useToast } from '../lib/toast'
import { LmsPreview, TextKeys } from './LmsPreview'
import { Field, FormSection, Switch } from './ui'

const pretty = (v: unknown) => JSON.stringify(v ?? {}, null, 2)

/**
 * A custom bundle activity: pick a bundle from the catalog, then give it this activity's topic:
 * its text (per language) and payload (the content, same in every language). The preview plays it live.
 */
export function CustomSection({
  value,
  onChange,
  onPayloadError,
  readOnly,
  title,
}: {
  value: CustomData
  onChange: (v: CustomData) => void
  onPayloadError: (e: string | null) => void
  readOnly?: boolean
  title: string
}) {
  const toast = useToast()
  const langs = useLangs()
  const { data: list } = useData<CustomBundle[]>('/cms/custom-bundles/')
  const { data: bundle } = useData<CustomBundle>(value.bundle ? `/cms/custom-bundles/${value.bundle}/` : null)
  const m = bundle?.id === value.bundle ? bundle.manifest : undefined
  // What's typed in the content box; null shows the saved payload (after a sample, AI reply or bundle switch).
  const [draft, setDraft] = useState<string | null>(null)
  const [jsonErr, setJsonErr] = useState<string | null>(null)
  const [ai, setAi] = useState(false)
  const json = draft ?? pretty(value.payload)

  const editJson = (text: string) => {
    setDraft(text)
    try {
      const v = JSON.parse(text || '{}')
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('The content must be a JSON object: { ... }')
      setJsonErr(null)
      onPayloadError(null)
      onChange({ ...value, payload: v })
    } catch (x) {
      const msg = `Content isn't valid JSON yet: ${(x as Error).message}`
      setJsonErr(msg)
      onPayloadError(msg)
    }
  }
  /** Replace the content from outside the box (sample, AI reply, another bundle). */
  const replace = (v: CustomData) => {
    setDraft(null)
    setJsonErr(null)
    onPayloadError(null)
    onChange(v)
  }

  const missing = useMemo(() => (m?.payloadSchema?.required ?? []).filter((k) => !(k in (value.payload ?? {}))), [m, value.payload])
  const useSample = () => replace({ ...value, payload: structuredClone(m?.sampleData?.payload ?? {}), text: { ...structuredClone(m?.sampleData?.text ?? {}), ...value.text } })
  const pick = (id: number | null) => {
    if (id === value.bundle) return
    if (value.bundle && Object.keys(value.payload ?? {}).length && !window.confirm('Switch bundle? This activity’s content and text are cleared, because each bundle reads different fields.')) return
    replace({ bundle: id, text: {}, payload: {} })
  }
  const usingSample = !Object.keys(value.payload ?? {}).length && !!m?.sampleData

  return (
    <>
      <FormSection title="Bundle" desc="The game this activity runs. Many activities can share one bundle, each on its own topic.">
        <Field label="Bundle from the catalog">
          <select className="select" value={value.bundle ?? ''} disabled={readOnly} onChange={(e) => pick(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Pick a bundle…</option>
            {list?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} · v{b.version}
              </option>
            ))}
          </select>
        </Field>
        {list && !list.length ? (
          <div className="box warn small">
            The catalog is empty. <Link to="/bundles">Upload a bundle</Link> first.
          </div>
        ) : null}
        {bundle && m ? (
          <div className="small muted">
            {bundle.description} <Link to={`/bundles`}>Open the catalog <ExternalLink size={12} aria-hidden /></Link>
          </div>
        ) : null}
        <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ fontWeight: 700 }}>Show in Games</div>
            <div className="small muted">On for every custom activity unless you switch it off. It stays in its course's sections as well.</div>
          </div>
          <Switch checked={value.game ?? true} onChange={(v) => onChange({ ...value, game: v })} label="Show in Games" disabled={readOnly} />
        </div>
        {bundle ? <ScoreRow scoring={bundle.scoring} on={value.leaderboard ?? true} game={value.game ?? true} readOnly={readOnly} onChange={(v) => onChange({ ...value, leaderboard: v })} /> : null}
      </FormSection>

      {value.bundle && m ? (
        <div className="bundle">
          <div className="stack" style={{ gap: 18, minWidth: 0 }}>
            <FormSection
              title="Content for this topic"
              desc="The bundle's content fields, the same in every language (questions' order, right answers, groups). Start from the sample, or let an AI write it for your topic."
              action={
                !readOnly ? (
                  <div className="row" style={{ gap: 6 }}>
                    {m.sampleData?.payload ? (
                      <button type="button" className="btn ghost sm" onClick={useSample}>Use sample</button>
                    ) : null}
                    <button type="button" className="btn outline sm" onClick={() => setAi((x) => !x)}>
                      <Sparkles size={14} /> Write with AI
                    </button>
                  </div>
                ) : null
              }
            >
              {ai && !readOnly ? (
                <AiContent
                  manifest={m}
                  topic={title}
                  langs={langs}
                  onApply={(r) => {
                    replace({ ...value, payload: r.payload, text: r.text })
                    setAi(false)
                    toast('Content applied. Check it in the preview, then save.')
                  }}
                />
              ) : null}
              {Object.keys(m.payloadSchema?.properties ?? {}).length ? (
                <ul className="file-list small">
                  {Object.entries(m.payloadSchema?.properties ?? {}).map(([k, p]) => (
                    <li key={k}>
                      <span className="mono">{k}</span>
                      {p.title ? ` · ${p.title}` : ''}
                      {p.description ? <span className="muted"> · {p.description}</span> : null}
                      {m.payloadSchema?.required?.includes(k) ? <span className="muted"> (needed)</span> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="small muted">This bundle has no content fields; leave it as {'{}'}.</span>
              )}
              <textarea className="input mono small" rows={10} value={json} readOnly={readOnly} spellCheck={false} onChange={(e) => editJson(e.target.value)} aria-label="Content (JSON)" aria-invalid={!!jsonErr} />
              {jsonErr ? <div className="small" style={{ color: 'var(--danger)' }}>{jsonErr}</div> : missing.length ? <div className="small" style={{ color: 'var(--danger)' }}>Still needed: {missing.join(', ')}</div> : null}
            </FormSection>

            <FormSection title="Text" desc="This activity's words, in each language. Empty fields use the bundle's own text, then English.">
              <TextKeys keys={m.activityTranslationKeys ?? []} value={value.text} onChange={(t: LangText) => onChange({ ...value, text: t })} languages={langs} placeholders={m.sampleData?.text} readOnly={readOnly} />
            </FormSection>
          </div>
          <LmsPreview
            title={bundle?.name}
            url={bundle?.url ?? null}
            bundleText={bundle?.text}
            activityText={usingSample ? { ...(m.sampleData?.text ?? {}) } : value.text}
            payload={usingSample ? m.sampleData?.payload ?? {} : value.payload}
            languages={langs}
            sampleNote={usingSample ? 'No content yet: playing the bundle’s sample.' : undefined}
          />
        </div>
      ) : null}
    </>
  )
}

/** Copy a prompt that writes this bundle's content for a topic, then paste the AI's JSON reply back. */
function AiContent({
  manifest,
  topic: startTopic,
  langs,
  onApply,
}: {
  manifest: NonNullable<CustomBundle['manifest']>
  topic: string
  langs: { code: string; name: string }[]
  onApply: (r: { payload: Record<string, unknown>; text: LangText }) => void
}) {
  const toast = useToast()
  const [topic, setTopic] = useState(startTopic)
  const [level, setLevel] = useState<string>('Class 6–8')
  const [items, setItems] = useState(6)
  const [reply, setReply] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const prompt = contentPrompt(manifest, { topic, level, items, languages: langs })

  const apply = () => {
    // The AI often wraps JSON in a ``` block or adds a sentence; take the outermost {...}.
    const start = reply.indexOf('{')
    const end = reply.lastIndexOf('}')
    try {
      const r = JSON.parse(reply.slice(start, end + 1))
      if (!r || typeof r.payload !== 'object' || Array.isArray(r.payload)) throw new Error('No "payload" object in the reply.')
      const text: LangText = {}
      for (const [lang, vals] of Object.entries((r.text ?? {}) as Record<string, unknown>)) {
        if (vals && typeof vals === 'object') text[lang] = Object.fromEntries(Object.entries(vals as Record<string, unknown>).map(([k, v]) => [k, String(v ?? '')]))
      }
      setErr(null)
      onApply({ payload: r.payload, text })
    } catch (x) {
      setErr(`Couldn't read the reply: ${(x as Error).message} Paste the whole JSON the AI gave.`)
    }
  }

  return (
    <div className="box stack" style={{ gap: 10 }}>
      <div className="grid grid-2">
        <Field label="Topic">
          <input className="input" value={topic} maxLength={160} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Parts of a plant" />
        </Field>
        <div className="grid grid-2">
          <Field label="Learners">
            <select className="select" value={level} onChange={(e) => setLevel(e.target.value)}>
              {LEVELS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </Field>
          <Field label="Items">
            <input className="input num" type="number" min={3} max={30} value={items} onChange={(e) => setItems(Math.min(30, Math.max(3, Number(e.target.value) || 3)))} />
          </Field>
        </div>
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn sm"
          onClick={() =>
            navigator.clipboard.writeText(prompt).then(
              () => toast('Prompt copied. Paste it into Claude, ChatGPT or Gemini.'),
              () => toast("Couldn't copy. Open the prompt below and copy it."),
            )
          }
        >
          <Copy size={14} /> 1. Copy prompt
        </button>
        <span className="small muted">for {langs.map((l) => l.name).join(', ')}</span>
      </div>
      <details className="more">
        <summary>See the prompt</summary>
        <textarea className="input mono small" rows={10} readOnly value={prompt} aria-label="Prompt for the AI" onFocus={(e) => e.target.select()} />
      </details>
      <Field label="2. Paste the AI's reply">
        <textarea className="input mono small" rows={5} value={reply} onChange={(e) => setReply(e.target.value)} placeholder='{ "payload": { ... }, "text": { "en": { ... } } }' />
      </Field>
      {err ? <div className="small" style={{ color: 'var(--danger)' }}>{err}</div> : null}
      <button type="button" className="btn outline sm" style={{ alignSelf: 'flex-start' }} disabled={!reply.trim()} onClick={apply}>
        3. Use this content
      </button>
    </div>
  )
}

/** How this game scores (set in the bundle's manifest) and whether students see a leaderboard of best scores. */
function ScoreRow({ scoring, on, game, readOnly, onChange }: { scoring?: BundleScoring; on: boolean; game: boolean; readOnly?: boolean; onChange: (v: boolean) => void }) {
  const sc = scoring ?? { type: 'percent', max: 100, label: '%', better: 'higher', leaderboard: true }
  const how = sc.type === 'points' ? `${sc.better === 'lower' ? 'Fewest' : 'Most'} ${sc.label} wins (up to ${sc.max.toLocaleString()})` : 'Score out of 100'
  return (
    <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
      <div>
        <div style={{ fontWeight: 700 }}>Leaderboard</div>
        <div className="small muted">
          {how}. {sc.leaderboard ? 'Students see their best score and, when on, a ranked list of best scores (first name and initial only; students can hide themselves).' : 'This bundle has no leaderboard.'} Needs the game_leaderboards flag.
        </div>
      </div>
      <Switch checked={sc.leaderboard && game && on} onChange={onChange} label="Leaderboard" disabled={readOnly || !sc.leaderboard || !game} />
    </div>
  )
}

