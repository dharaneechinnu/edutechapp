import { Bot, CheckCircle2, KeyRound, Plus, Send, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, type AIKind, type AIProvider, type AIUsage, type MentorConfig } from '../api'
import { Confirm, Drawer, DrawerCancel, Empty, Field, Seg, Spinner, StringList, Switch } from '../components/ui'
import { fmtDate, openRow } from '../lib'
import { useToast } from '../toast'
import { useCan } from '../useSession'
import { useData } from '../useData'
import { useDirty } from '../useDirty'
import { PageTitle } from '../components/Layout'

const KIND_LABEL: Record<AIKind, string> = {
  anthropic: 'Claude (Anthropic)',
  openai: 'ChatGPT (OpenAI)',
  deepseek: 'DeepSeek',
  xai: 'Grok (xAI)',
  gemini: 'Gemini (Google)',
  mistral: 'Mistral',
  groq: 'Groq',
  openrouter: 'OpenRouter',
  custom: 'Other (OpenAI-compatible)',
}
// Only Claude's current IDs are listed; other providers rename models often, so type the ID from their docs.
const MODEL_HINTS: Partial<Record<AIKind, string[]>> = { anthropic: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'] }
const SCREEN_LABEL: Record<string, string> = { home: 'Home', library: 'Library', settings: 'Settings', course: 'Course', note: 'Notes', player: 'Video player', search: 'Search', streak: 'Streak', notifications: 'Notifications', certificates: 'Certificates' }

type Tab = 'mentor' | 'providers' | 'usage'

export default function AiMentor() {
  const canSettings = useCan('settings')
  const [tab, setTab] = useState<Tab>('mentor')
  return (
    <>
      <div className="page-head">
        <PageTitle>AI mentor</PageTitle>
      </div>
      <p className="muted" style={{ marginTop: -8, marginBottom: 16 }}>
        A coding mentor learners can open from a floating button in the app. Write how it should help here, and choose which AI provider answers. Changes reach the app at once.
      </p>
      <div style={{ marginBottom: 16 }}>
        <Seg
          value={tab}
          onChange={setTab}
          options={[{ value: 'mentor', label: 'Mentor' }, ...(canSettings ? [{ value: 'providers' as Tab, label: 'Providers & keys' }] : []), { value: 'usage', label: 'Usage' }]}
        />
      </div>
      {tab === 'mentor' ? <MentorTab /> : tab === 'providers' ? <ProvidersTab /> : <UsageTab />}
    </>
  )
}

// ---------- mentor ----------

function MentorTab() {
  const toast = useToast()
  const canWrite = useCan('content', true)
  const { data, error, setData } = useData<MentorConfig>('/cms/mentor/')
  if (error) return <div className="error-box">{error}</div>
  if (!data) return <Spinner />
  return <MentorForm key={data.updated} initial={data} readOnly={!canWrite} onSaved={(d) => (setData(d), toast('Mentor saved'))} />
}

function MentorForm({ initial, readOnly, onSaved }: { initial: MentorConfig; readOnly: boolean; onSaved: (d: MentorConfig) => void }) {
  const [m, setM] = useState(initial)
  const dirty = useDirty(m)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = (p: Partial<MentorConfig>) => setM((x) => ({ ...x, ...p }))
  const screens = m.screens.length ? m.screens : m.all_screens

  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      const { all_screens: _a, updated: _u, ...body } = m
      onSaved(await api<MentorConfig>('/cms/mentor/', { method: 'PATCH', body: { ...body, suggestions: m.suggestions.filter((s) => s.trim()) } }))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mentor-layout">
      <div className={`card stack ${readOnly ? 'ro' : ''}`} style={{ padding: 20, gap: 16 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 700 }}>Mentor on</div>
            <div className="small muted">Shows the floating button in the app. It also needs a working provider.</div>
          </div>
          <Switch checked={m.is_enabled} onChange={(v) => set({ is_enabled: v })} label="Mentor on" />
        </div>
        <div className="grid grid-2">
          <Field label="Name">
            <input className="input" maxLength={30} value={m.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Greeting" hint="First message in a new chat">
            <input className="input" maxLength={200} value={m.greeting} onChange={(e) => set({ greeting: e.target.value })} />
          </Field>
        </div>
        <Field label="Instructions" hint="Who the mentor is and how it should teach. Safety rules from Curiomate are always added after these.">
          <textarea className="textarea instructions" maxLength={8000} value={m.instructions} onChange={(e) => set({ instructions: e.target.value })} />
        </Field>
        <Field label="Starter questions" hint="Shown in an empty chat. Up to 6.">
          <StringList value={m.suggestions} onChange={(v) => set({ suggestions: v.slice(0, 6) })} placeholder="Explain recursion with a tiny example" addLabel="Add question" />
        </Field>
        <div className="grid grid-3">
          <Field label="Questions per learner a day">
            <input className="input" type="number" min={1} max={500} value={m.daily_limit} onChange={(e) => set({ daily_limit: Number(e.target.value) })} />
          </Field>
          <Field label="Earlier messages it remembers">
            <input className="input" type="number" min={2} max={40} value={m.history_turns} onChange={(e) => set({ history_turns: Number(e.target.value) })} />
          </Field>
          <Field label="Longest question (characters)">
            <input className="input" type="number" min={200} max={8000} step={100} value={m.max_message_chars} onChange={(e) => set({ max_message_chars: Number(e.target.value) })} />
          </Field>
        </div>
        <div className="field">
          <span>Floating button shows on</span>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {m.all_screens.map((s) => {
              const on = screens.includes(s)
              return (
                <button
                  key={s}
                  type="button"
                  className={`chip ${on ? 'on' : ''}`}
                  aria-pressed={on}
                  onClick={() => {
                    const next = on ? screens.filter((x) => x !== s) : [...screens, s]
                    set({ screens: next.length === m.all_screens.length ? [] : next })
                  }}
                >
                  {SCREEN_LABEL[s] ?? s}
                </button>
              )
            })}
          </div>
          <small>Never on Reels (it would cover the buttons), during a practice or activity, or while signing in.</small>
        </div>
        {err ? <div className="error-box">{err}</div> : null}
        {!readOnly ? (
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            {dirty ? <span className="pill draft">Unsaved</span> : null}
            <button className="btn" onClick={save} disabled={busy || !dirty}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        ) : null}
      </div>
      <TryIt name={initial.name} />
    </div>
  )
}

/** Chat with the saved mentor, as a learner would. */
function TryIt({ name }: { name: string }) {
  const [msgs, setMsgs] = useState<{ role: 'user' | 'assistant' | 'error'; text: string }[]>([])
  const [text, setText] = useState('')
  const [convo, setConvo] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [msgs])

  const send = async () => {
    const q = text.trim()
    if (!q || busy) return
    setText('')
    setMsgs((m) => [...m, { role: 'user', text: q }])
    setBusy(true)
    try {
      const r = await api<{ conversation: number; message: { text: string } }>('/mentor/chat/', { method: 'POST', body: { message: q, conversation: convo, context: { screen: 'cms' } } })
      setConvo(r.conversation)
      setMsgs((m) => [...m, { role: 'assistant', text: r.message.text }])
    } catch (e) {
      setMsgs((m) => [...m, { role: 'error', text: (e as Error).message }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card try-it">
      <div className="row" style={{ padding: '14px 16px', borderBottom: '1px solid var(--line-soft)' }}>
        <Bot size={18} />
        <b className="grow">Try {name}</b>
        {msgs.length ? (
          <button className="btn ghost sm" onClick={() => (setMsgs([]), setConvo(null))}>
            New chat
          </button>
        ) : null}
      </div>
      <div className="try-log">
        {msgs.length === 0 ? <div className="small muted" style={{ padding: 8 }}>Uses the saved instructions and your first working provider. Save changes before trying them.</div> : null}
        {msgs.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            {m.text}
          </div>
        ))}
        {busy ? <div className="bubble assistant muted">Thinking…</div> : null}
        <div ref={end} />
      </div>
      <form
        className="row"
        style={{ padding: 12, borderTop: '1px solid var(--line-soft)' }}
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <input className="input grow" value={text} placeholder="Ask like a learner would…" onChange={(e) => setText(e.target.value)} aria-label="Question" />
        <button className="btn" disabled={busy || !text.trim()} aria-label="Send">
          <Send size={16} />
        </button>
      </form>
    </div>
  )
}

// ---------- providers ----------

function ProvidersTab() {
  const toast = useToast()
  const { data, error, reload, setData } = useData<AIProvider[]>('/cms/ai-providers/')
  const [editing, setEditing] = useState<Partial<AIProvider> | null>(null)
  const [testing, setTesting] = useState<number | null>(null)

  const runTest = async (p: AIProvider) => {
    setTesting(p.id)
    try {
      const r = await api<{ ok: boolean; message: string; latency_ms: number }>(`/cms/ai-providers/${p.id}/test/`, { method: 'POST' })
      toast(r.ok ? `${p.name}: ${r.message} (${(r.latency_ms / 1000).toFixed(1)} s)` : `${p.name}: ${r.message}`, r.ok ? 'ok' : 'err')
      reload()
    } finally {
      setTesting(null)
    }
  }

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap' }}>
        <span className="small muted">Enabled providers are tried in priority order. If one fails (outage, rate limit, bad key), the next answers.</span>
        <button className="btn" onClick={() => setEditing({ kind: 'anthropic', name: 'Claude', model: 'claude-opus-5-5', priority: (data?.length ?? 0) + 1, is_enabled: true, max_output_tokens: 1500, timeout_seconds: 45, effort: '' })}>
          <Plus size={17} /> Add provider
        </button>
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty icon={<KeyRound size={30} />} title="No AI provider yet. Add one with its API key." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 40 }}>#</th>
                  <th>Provider</th>
                  <th className="hide-sm">Key</th>
                  <th>Last test</th>
                  <th aria-label="Test" />
                  <th style={{ width: 70 }}>On</th>
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id} {...openRow(() => setEditing(p))}>
                    <td className="num muted">{p.priority}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      <div className="small muted">
                        {KIND_LABEL[p.kind]} · <span className="mono">{p.model}</span>
                      </div>
                    </td>
                    <td className="hide-sm mono small">{p.key_hint || '—'}</td>
                    <td className="small">
                      {p.last_test_ok === null ? (
                        <span className="muted">Not tested</span>
                      ) : (
                        <span className="row" style={{ gap: 5, color: p.last_test_ok ? 'var(--green-text)' : 'var(--danger)' }} title={p.last_test_message}>
                          {p.last_test_ok ? <CheckCircle2 size={15} /> : <XCircle size={15} />} {p.last_test_ok ? 'Working' : 'Failed'} · {fmtDate(p.last_test_at)}
                        </span>
                      )}
                    </td>
                    <td onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <button className="btn outline sm" disabled={testing === p.id} onClick={() => runTest(p)}>
                        {testing === p.id ? 'Testing…' : 'Test'}
                      </button>
                    </td>
                    <td onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <Switch
                        checked={p.is_enabled}
                        label={`${p.name} on`}
                        onChange={async (v) => {
                          setData((d) => d?.map((x) => (x.id === p.id ? { ...x, is_enabled: v } : x)) ?? d)
                          await api(`/cms/ai-providers/${p.id}/`, { method: 'PATCH', body: { is_enabled: v } })
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="small muted" style={{ marginTop: 12 }}>
        API keys are encrypted on the server and never shown again. Only Admins and Super admins see this tab.
      </p>
      {editing ? <ProviderForm initial={editing} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), reload())} /> : null}
    </>
  )
}

function ProviderForm({ initial, onClose, onSaved }: { initial: Partial<AIProvider>; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [p, setP] = useState<Partial<AIProvider>>(structuredClone(initial))
  const [key, setKey] = useState('')
  const dirty = useDirty(p) || !!key
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const isNew = !p.id
  const set = (x: Partial<AIProvider>) => setP((o) => ({ ...o, ...x }))
  const hints = MODEL_HINTS[p.kind as AIKind] ?? []
  const { data: kinds } = useData<{ kind: AIKind; label: string; base_url: string }[]>('/cms/ai-provider-kinds/')
  const defaultUrl = kinds?.find((k) => k.kind === p.kind)?.base_url

  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      const body = { name: p.name, kind: p.kind, model: p.model, base_url: p.base_url ?? '', is_enabled: p.is_enabled, priority: p.priority, max_output_tokens: p.max_output_tokens, timeout_seconds: p.timeout_seconds, effort: p.effort ?? '', ...(key ? { api_key: key } : {}) }
      const saved = await api<AIProvider>(isNew ? '/cms/ai-providers/' : `/cms/ai-providers/${p.id}/`, { method: isNew ? 'POST' : 'PATCH', body })
      const r = await api<{ ok: boolean; message: string }>(`/cms/ai-providers/${saved.id}/test/`, { method: 'POST' })
      toast(r.ok ? `Saved and tested: ${r.message}` : `Saved, but the test failed: ${r.message}`, r.ok ? 'ok' : 'err')
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const canSave = !busy && !!p.name?.trim() && !!p.model?.trim() && (!isNew || !!key) && (p.kind !== 'custom' || !!p.base_url)
  return (
    <Drawer
      dirty={dirty}
      onSave={canSave ? save : undefined}
      title={isNew ? 'Add AI provider' : p.name}
      onClose={onClose}
      footer={
        <>
          {!isNew ? (
            <button className="btn outline" style={{ marginRight: 'auto', color: 'var(--danger)' }} onClick={() => setConfirm(true)}>
              Delete
            </button>
          ) : null}
          <DrawerCancel />
          <button className="btn" onClick={save} disabled={!canSave}>
            {busy ? 'Saving & testing…' : 'Save & test'}
          </button>
        </>
      }
    >
      <Field label="Provider">
        <select className="select" value={p.kind} disabled={!isNew} onChange={(e) => set({ kind: e.target.value as AIKind, model: MODEL_HINTS[e.target.value as AIKind]?.[0] ?? '', name: KIND_LABEL[e.target.value as AIKind].split(' (')[0], effort: '' })}>
          {Object.entries(KIND_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-2">
        <Field label="Name" hint="Only staff see this">
          <input className="input" value={p.name ?? ''} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Model ID" hint={hints.length ? 'Pick one or type another' : "Exactly as in the provider's docs"}>
          <input className="input mono" list="model-hints" value={p.model ?? ''} onChange={(e) => set({ model: e.target.value.trim() })} />
          <datalist id="model-hints">{hints.map((h) => <option key={h} value={h} />)}</datalist>
        </Field>
      </div>
      <Field label="API key" hint={isNew ? 'Stored encrypted. You can’t see it again after saving.' : `Saved key ${p.key_hint || ''}. Leave empty to keep it.`}>
        <input className="input mono" type="password" autoComplete="off" value={key} placeholder={isNew ? 'Paste the key' : '••••••••'} onChange={(e) => setKey(e.target.value)} />
      </Field>
      {p.kind === 'custom' || p.base_url ? (
        <Field label="Endpoint URL" hint="OpenAI-compatible base URL, e.g. https://api.together.xyz/v1">
          <input className="input mono" value={p.base_url ?? ''} onChange={(e) => set({ base_url: e.target.value.trim() })} />
        </Field>
      ) : (
        <div className="small muted">
          Endpoint: <span className="mono">{p.kind === 'anthropic' ? 'Anthropic API (official SDK)' : defaultUrl || p.endpoint}</span>{' '}
          <button type="button" className="btn ghost sm" onClick={() => set({ base_url: defaultUrl || p.endpoint || 'https://' })}>
            Change
          </button>
        </div>
      )}
      <div className="grid grid-3">
        <Field label="Priority" hint="1 answers first">
          <input className="input" type="number" min={1} max={99} value={p.priority ?? 1} onChange={(e) => set({ priority: Number(e.target.value) })} />
        </Field>
        <Field label="Longest answer (tokens)">
          <input className="input" type="number" min={64} max={16000} step={100} value={p.max_output_tokens ?? 1500} onChange={(e) => set({ max_output_tokens: Number(e.target.value) })} />
        </Field>
        <Field label="Time limit (seconds)">
          <input className="input" type="number" min={5} max={120} value={p.timeout_seconds ?? 45} onChange={(e) => set({ timeout_seconds: Number(e.target.value) })} />
        </Field>
      </div>
      {p.kind === 'anthropic' ? (
        <Field label="Effort" hint="How hard Claude thinks. Low is fast and cheap, good for chat; higher helps hard debugging questions.">
          <Seg value={p.effort ?? ''} onChange={(v) => set({ effort: v })} options={[{ value: '', label: 'Default' }, { value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }]} />
        </Field>
      ) : null}
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 600 }}>On</span>
        <Switch checked={!!p.is_enabled} onChange={(v) => set({ is_enabled: v })} label="Provider on" />
      </div>
      {!isNew && p.last_test_message ? <div className={`box small ${p.last_test_ok ? '' : 'warn'}`}>Last test: {p.last_test_message}</div> : null}
      {err ? <div className="error-box">{err}</div> : null}
      {confirm ? (
        <Confirm
          title="Delete this provider?"
          text="Its key is deleted too. Usage numbers stay."
          onNo={() => setConfirm(false)}
          onYes={async () => {
            await api(`/cms/ai-providers/${p.id}/`, { method: 'DELETE' })
            toast('Provider deleted')
            onSaved()
          }}
        />
      ) : null}
    </Drawer>
  )
}

// ---------- usage ----------

function UsageTab() {
  const { data, error } = useData<AIUsage>('/cms/ai-usage/')
  if (error) return <div className="error-box">{error}</div>
  if (!data) return <Spinner />
  const n = (v: number) => v.toLocaleString()
  return (
    <>
      <div className="grid grid-3" style={{ marginBottom: 16 }}>
        <div className="card stat">
          <div>
            <div className="stat-label">Questions today</div>
            <div className="stat-value num">{n(data.mentor_today)}</div>
          </div>
        </div>
        <div className="card stat">
          <div>
            <div className="stat-label">Learners today</div>
            <div className="stat-value num">{n(data.learners_today)}</div>
          </div>
        </div>
        <div className="card stat">
          <div>
            <div className="stat-label">Calls, last 7 days</div>
            <div className="stat-value num">{n(data.providers.reduce((a, p) => a + p.calls, 0))}</div>
          </div>
        </div>
      </div>
      <div className="card">
        {data.providers.length === 0 ? (
          <Empty icon={<Bot size={30} />} title="No AI calls in the last 7 days" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Provider (last 7 days)</th>
                  <th style={{ textAlign: 'right' }}>Calls</th>
                  <th style={{ textAlign: 'right' }}>Failed</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Tokens in</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Tokens out</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Avg time</th>
                </tr>
              </thead>
              <tbody>
                {data.providers.map((p) => (
                  <tr key={p.provider}>
                    <td style={{ fontWeight: 600 }}>{p.provider}</td>
                    <td className="num" style={{ textAlign: 'right' }}>{n(p.calls)}</td>
                    <td className="num" style={{ textAlign: 'right', color: p.failed ? 'var(--danger)' : undefined }}>{n(p.failed)}</td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>{n(p.input_tokens)}</td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>{n(p.output_tokens)}</td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>{p.avg_ms === null ? '—' : `${(p.avg_ms / 1000).toFixed(1)} s`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="small muted" style={{ marginTop: 12 }}>Only counts are kept here. Learners' messages are private to them.</p>
    </>
  )
}
