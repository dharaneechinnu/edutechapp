import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import type { ContentMetaRow, Difficulty, LinkKind, Taxonomy } from '../api/client'
import { useData } from '../hooks/useData'
import { useAssistOn, useSuggest } from '../hooks/useAssist'
import { SuggestionCard } from './SuggestionCard'
import { useToast } from '../lib/toast'
import { Field, FormSection, Seg, Switch } from './ui'

const DIFFICULTY: { value: Difficulty; label: string }[] = [
  { value: '', label: 'Not set' },
  { value: 'intro', label: 'Intro' },
  { value: 'core', label: 'Core' },
  { value: 'stretch', label: 'Stretch' },
]

/** Fields an AI suggestion filled show this badge until a person saves them. */
function AiBadge({ on }: { on: boolean }) {
  return on ? (
    <span className="pill blue" title="Filled by an AI suggestion. Check it, then save." style={{ marginLeft: 6 }}>
      <Sparkles size={12} aria-hidden /> AI
    </span>
  ) : null
}

type Form = Omit<ContentMetaRow, 'tags' | 'objectives'> & { tags: string; objectives: string }
const toForm = (m: ContentMetaRow): Form => ({ ...m, tags: m.tags.join(', '), objectives: m.objectives.join('\n') })

/**
 * What an item is about: subject, topic, tags, difficulty, who it suits and how long it takes. Used for search, for
 * suggestions in the app, and (later) by the AI assistant. It saves on its own button, apart from the editor's Save.
 */
export function MetadataPanel(props: { kind: LinkKind; uid?: string; readOnly?: boolean }) {
  // A fresh panel per item, so unsaved edits never follow the editor to the next record.
  return <Panel key={`${props.kind}:${props.uid ?? 'new'}`} {...props} />
}

function Panel({ kind, uid, readOnly }: { kind: LinkKind; uid?: string; readOnly?: boolean }) {
  const toast = useToast()
  const tax = useData<Taxonomy>(uid ? '/cms/taxonomy/' : null)
  const meta = useData<ContentMetaRow>(uid ? `/cms/meta/${kind}/${uid}/` : null)
  const [form, setForm] = useState<Form | null>(null)
  const [busy, setBusy] = useState(false)
  const assistOn = useAssistOn()
  const suggest = useSuggest('metadata', uid ? `${kind}:${uid}` : null)

  if (!uid) {
    return (
      <FormSection title="Subject and tags" desc="Save this item first, then say what it is about.">
        <span className="small muted">Nothing to describe yet.</span>
      </FormSection>
    )
  }
  if (meta.error) return <FormSection title="Subject and tags"><div className="error-box">{meta.error}</div></FormSection>
  if (!meta.data || !tax.data) return <FormSection title="Subject and tags"><span className="small muted">Loading…</span></FormSection>

  const f = form ?? toForm(meta.data)
  const dirty = form !== null
  const set = (patch: Partial<Form>) => setForm({ ...f, ...patch })
  const subject = tax.data.subjects.find((s) => s.id === f.subject)
  const topic = subject?.topics.find((t) => t.id === f.topic)
  const ai = (field: string) => f.origin[field] === 'ai'

  const save = async () => {
    setBusy(true)
    try {
      const saved = await api<ContentMetaRow>(`/cms/meta/${kind}/${uid}/`, {
        method: 'PUT',
        body: {
          description: f.description,
          subject: f.subject,
          topic: f.topic,
          subtopic: f.subtopic,
          tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean),
          objectives: f.objectives.split('\n').map((t) => t.trim()).filter(Boolean),
          difficulty: f.difficulty,
          audience: f.audience,
          class_from: f.class_from,
          class_to: f.class_to,
          minutes: f.minutes,
          reviewed: f.reviewed,
        },
      })
      meta.setData(saved)
      setForm(null)
      toast('Subject and tags saved')
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setBusy(false)
    }
  }
  const num = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.round(Number(v))) || null)

  return (
    <FormSection
      title="Subject and tags"
      desc={<>What this is about and who it suits. Used for search and for suggestions in the app. Edit the lists under <Link to="/taxonomy">Subjects &amp; tags</Link>.</>}
      action={
        readOnly ? null : (
          <div className="row" style={{ gap: 6 }}>
            {assistOn && !dirty ? (
              <button type="button" className="btn ghost sm" onClick={suggest.ask} disabled={suggest.busy} title="Ask the AI assistant. You review the answer before anything is saved.">
                <Sparkles size={15} /> {suggest.busy ? 'Thinking…' : 'Suggest'}
              </button>
            ) : null}
            {dirty ? (
              <button type="button" className="btn ghost sm" onClick={() => setForm(null)} disabled={busy}>
                Undo
              </button>
            ) : null}
            <button type="button" className="btn sm" onClick={save} disabled={!dirty || busy}>
              {busy ? 'Saving…' : 'Save details'}
            </button>
          </div>
        )
      }
    >
      {suggest.current && suggest.current.status !== 'failed' ? (
        <SuggestionCard s={suggest.current} readOnly={readOnly} onDone={(s) => { suggest.setCurrent(s.status === 'pending' ? s : null); meta.reload() }} />
      ) : null}
      <fieldset disabled={readOnly} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 12 }}>
        <Field label="Short description" hint="One or two plain sentences, up to 300 characters.">
          <textarea className="textarea" rows={2} maxLength={300} value={f.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        {ai('description') ? <AiBadge on /> : null}
        <div className="grid grid-2">
          <Field label="Subject">
            <select className="select" value={f.subject ?? ''} onChange={(e) => set({ subject: e.target.value ? Number(e.target.value) : null, topic: null, subtopic: null })}>
              <option value="">Not set</option>
              {tax.data.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Topic">
            <select className="select" value={f.topic ?? ''} disabled={!subject} onChange={(e) => set({ topic: e.target.value ? Number(e.target.value) : null, subtopic: null })}>
              <option value="">{subject ? 'Not set' : 'Choose a subject first'}</option>
              {subject?.topics.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </Field>
          {topic?.children?.length ? (
            <Field label="Subtopic">
              <select className="select" value={f.subtopic ?? ''} onChange={(e) => set({ subtopic: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Not set</option>
                {topic.children.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field label="Tags" hint="Separate with commas, e.g. loops, beginner. Up to 15.">
            <input className="input" value={f.tags} onChange={(e) => set({ tags: e.target.value })} list="cm-tags" />
          </Field>
        </div>
        <datalist id="cm-tags">
          {tax.data.tags.map((t) => (
            <option key={t.id} value={t.name} />
          ))}
        </datalist>
        <Field label="What learners can do after it" hint="One short line each, up to 8.">
          <textarea className="textarea" rows={3} value={f.objectives} onChange={(e) => set({ objectives: e.target.value })} placeholder="e.g. Trace what a while loop prints" />
        </Field>
        <div className="field">
          <span>Difficulty <AiBadge on={ai('difficulty')} /></span>
          <Seg value={f.difficulty} onChange={(v) => set({ difficulty: v })} options={DIFFICULTY} label="Difficulty" />
        </div>
        <div className="grid grid-2">
          <Field label="Suits">
            <select className="select" value={f.audience} onChange={(e) => set({ audience: e.target.value as Form['audience'] })}>
              <option value="any">Anyone</option>
              <option value="school">School students</option>
              <option value="college">College students</option>
            </select>
          </Field>
          <Field label="Minutes" hint="About how long it takes">
            <input className="input num" inputMode="numeric" value={f.minutes ?? ''} onChange={(e) => set({ minutes: num(e.target.value) })} />
          </Field>
          {f.audience !== 'college' ? (
            <>
              <Field label="From class">
                <input className="input num" inputMode="numeric" value={f.class_from ?? ''} onChange={(e) => set({ class_from: num(e.target.value) })} placeholder="1–12" />
              </Field>
              <Field label="To class">
                <input className="input num" inputMode="numeric" value={f.class_to ?? ''} onChange={(e) => set({ class_to: num(e.target.value) })} placeholder="1–12" />
              </Field>
            </>
          ) : null}
        </div>
        {Object.keys(f.origin).length ? (
          <div className="row" style={{ gap: 10 }}>
            <Switch checked={f.reviewed} onChange={(v) => set({ reviewed: v })} label="Checked by a person" disabled={readOnly} />
            <span className="small">Checked by a person. Fields marked AI came from a suggestion.</span>
          </div>
        ) : null}
      </fieldset>
    </FormSection>
  )
}
