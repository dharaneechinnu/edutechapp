import { ArrowRight, Link2, Plus, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { ContentLinkRow, LinkEnd, LinkKind, LinkRelation, LinkSurface } from '../api/client'
import { useData } from '../hooks/useData'
import { useAssistOn, useSuggest } from '../hooks/useAssist'
import { SuggestionCard } from './SuggestionCard'
import { useToast } from '../lib/toast'
import { Field, FormSection, RowTools, Seg } from './ui'

/** In the order staff usually think of them. The words match docs/connected-learning.md. */
const RELATIONS: { value: LinkRelation; label: string; hint: string }[] = [
  { value: 'next', label: 'Next', hint: 'What to do after this' },
  { value: 'practice', label: 'Practice', hint: 'Try it yourself' },
  { value: 'related', label: 'Related', hint: 'Same idea, another way in' },
  { value: 'prerequisite', label: 'Before this', hint: 'What to know first (shown until it is done)' },
  { value: 'alternative', label: 'Another way', hint: 'Explains it differently (after a failed quiz)' },
  { value: 'advanced', label: 'Go further', hint: 'Harder, for after a pass' },
]
const relLabel = (r: LinkRelation) => RELATIONS.find((x) => x.value === r)?.label ?? r

/** Places in the app, and which of them each kind of item has. */
const SURFACES: Record<LinkSurface, string> = {
  reel: 'After the reel',
  lesson: 'On the lesson',
  quiz_fail: 'Quiz not passed',
  quiz_pass: 'Quiz passed / done',
  course_done: 'Course finished',
}
const surfacesFor = (kind: LinkKind, type?: string): LinkSurface[] =>
  kind === 'reel' ? ['reel'] : kind === 'course' ? ['course_done'] : type === 'quiz' ? ['quiz_fail', 'quiz_pass'] : type === 'custom' ? ['quiz_pass'] : ['lesson', 'quiz_pass']

const kindLabel = (e: LinkEnd) => (e.kind === 'activity' ? ({ video: 'Video', notes: 'Notes', quiz: 'Quiz', custom: 'Custom activity' } as Record<string, string>)[e.type ?? ''] ?? 'Activity' : e.kind === 'course' ? 'Course' : e.kind === 'path' ? 'Learning path' : 'Reel')

export function EndLine({ e }: { e: LinkEnd }) {
  if (e.missing) return <span className="muted">Deleted item</span>
  return (
    <span>
      <strong>{e.title}</strong> <span className="small muted">· {kindLabel(e)}{e.published ? '' : ' · draft, hidden from learners'}</span>
    </span>
  )
}

/**
 * "Next steps" for one item: what students are offered after it (or instead of it, after a failed quiz).
 * Every change saves at once, apart from the editor's own Save, so it never leaves the editor dirty.
 * Viewers see the links and the preview, without controls.
 */
export function ConnectionsPanel(props: { kind: LinkKind; uid?: string; type?: string; readOnly?: boolean }) {
  // A fresh panel per item, so a half-filled "Add link" never follows the editor to the next record.
  return <Panel key={`${props.kind}:${props.uid ?? 'new'}`} {...props} />
}

function Panel({ kind, uid, type, readOnly }: { kind: LinkKind; uid?: string; type?: string; readOnly?: boolean }) {
  const toast = useToast()
  const source = uid ? `${kind}:${uid}` : null
  const out = useData<ContentLinkRow[]>(source ? `/cms/links/?source=${encodeURIComponent(source)}` : null)
  const incoming = useData<ContentLinkRow[]>(source ? `/cms/links/?target=${encodeURIComponent(source)}` : null)
  const places = surfacesFor(kind, type)
  const [picked, setSurface] = useState<LinkSurface>(places[0])
  // An activity whose type changed keeps a moment only if its new type has it.
  const surface = places.includes(picked) ? picked : places[0]
  const preview = useData<ContentLinkRow[]>(source && uid ? `/cms/links/preview/${kind}/${uid}/?surface=${surface}&v=${out.data?.length ?? 0}` : null)
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const assistOn = useAssistOn()
  const ai = useSuggest('links', source)

  if (!source) {
    return (
      <FormSection title="Next steps" desc="Save this item first, then link what students should do next.">
        <span className="small muted">Nothing to link yet.</span>
      </FormSection>
    )
  }
  const links = out.data ?? []
  /** Runs one change; true when it saved. */
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try {
      await fn()
      toast(done)
      out.reload()
      preview.reload()
      return true
    } catch (e) {
      toast((e as Error).message, 'err')
      return false
    } finally {
      setBusy(false)
    }
  }
  const move = (i: number, by: -1 | 1) => {
    const ids = links.map((l) => l.id)
    ;[ids[i], ids[i + by]] = [ids[i + by], ids[i]]
    run(() => api('/cms/links/reorder/', { method: 'POST', body: { ids } }), 'Order saved')
  }

  return (
    <FormSection
      title={`Next steps · ${links.length}`}
      desc="What students are offered after this item. The app shows up to 3 that fit the moment, unfinished ones first. Changes here save straight away."
      action={
        readOnly || adding ? null : (
          <div className="row" style={{ gap: 6 }}>
            {assistOn && kind !== 'path' ? (
              <button type="button" className="btn ghost sm" onClick={ai.ask} disabled={ai.busy} title="Ask the AI assistant. You review the answer before anything is saved.">
            <Sparkles size={15} /> {ai.busy ? 'Thinking…' : 'Suggest'}
          </button>
            ) : null}
            <button type="button" className="btn ghost sm" onClick={() => setAdding(true)}>
              <Plus size={15} /> Add link
            </button>
          </div>
        )
      }
    >
      {ai.current && ai.current.status !== 'failed' ? (
        <SuggestionCard s={ai.current} readOnly={readOnly} onDone={(s) => { ai.setCurrent(s.status === 'pending' ? s : null); out.reload(); preview.reload() }} />
      ) : null}
      {out.error ? <div className="small" style={{ color: 'var(--danger)' }}>{out.error}</div> : null}
      {out.data === null && !out.error ? <span className="small muted">Loading links…</span> : null}
      {out.data && !links.length && !adding ? <span className="small muted">No links yet. Students see no suggestions here until you add one.</span> : null}
      <div className="stack" style={{ gap: 8 }}>
        {links.map((l, i) => (
          <div className="list-row" key={l.id} style={{ justifyContent: 'space-between' }}>
            <span className="pill blue" title={RELATIONS.find((r) => r.value === l.relation)?.hint}>{relLabel(l.relation)}</span>
            <div className="grow stack" style={{ gap: 2 }}>
              <EndLine e={l.target} />
              {l.note ? <span className="small muted">“{l.note}”</span> : null}
            </div>
            {readOnly ? null : (
              <RowTools
                label={`link to ${l.target.title ?? 'item'}`}
                onUp={i && !busy ? () => move(i, -1) : undefined}
                onDown={i < links.length - 1 && !busy ? () => move(i, 1) : undefined}
                onDelete={() => run(() => api(`/cms/links/${l.id}/`, { method: 'DELETE' }), 'Link removed')}
              />
            )}
          </div>
        ))}
      </div>
      {adding ? <AddLink source={source} busy={busy} onCancel={() => setAdding(false)} onAdd={(body) => run(() => api('/cms/links/', { method: 'POST', body }), 'Link added').then((ok) => ok && setAdding(false))} /> : null}

      <div className="box" style={{ marginTop: 8 }}>
        <div className="box-head" style={{ flexWrap: 'wrap' }}>
          <strong className="grow">What a student sees</strong>
          {places.length > 1 ? <Seg value={surface} onChange={setSurface} options={places.map((p) => ({ value: p, label: SURFACES[p] }))} label="Moment in the app" /> : <span className="small muted">{SURFACES[places[0]]}</span>}
        </div>
        {preview.data && preview.data.length ? (
          <ol className="stack" style={{ gap: 4, margin: 0, paddingLeft: 18 }}>
            {preview.data.map((l, i) => (
              <li key={l.id}>
                <EndLine e={l.target} /> {i === 0 ? <span className="pill live" style={{ marginLeft: 6 }}>Main</span> : null}
              </li>
            ))}
          </ol>
        ) : (
          <span className="small muted">Nothing at this moment. Only some link types fit each moment (see the type's hint).</span>
        )}
      </div>

      {incoming.data && incoming.data.length ? (
        <div className="stack" style={{ gap: 4 }}>
          <span className="small muted">Linked from {incoming.data.length} other {incoming.data.length === 1 ? 'item' : 'items'}:</span>
          {incoming.data.map((l) => (
            <div key={l.id} className="small row" style={{ gap: 6 }}>
              <Link2 size={13} aria-hidden /> <EndLine e={l.source} /> <ArrowRight size={13} aria-hidden /> <span className="muted">{relLabel(l.relation)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </FormSection>
  )
}

function AddLink({ source, busy, onAdd, onCancel }: { source: string; busy: boolean; onAdd: (body: { source: string; target: string; relation: LinkRelation; note: string }) => void; onCancel: () => void }) {
  const [relation, setRelation] = useState<LinkRelation>('next')
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<'' | LinkKind>('')
  const [picked, setPicked] = useState<LinkEnd | null>(null)
  const [note, setNote] = useState('')
  const [term, setTerm] = useState('')
  // Search as they type, after a short pause.
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250)
    return () => clearTimeout(t)
  }, [q])
  const results = useData<LinkEnd[]>(picked ? null : `/cms/search/?q=${encodeURIComponent(term)}${kind ? `&kind=${kind}` : ''}`)
  const self = source.split(':')[1]
  const noteBad = /[<>]/.test(note)

  return (
    <div className="box">
      <div className="grid grid-2">
        <Field label="Link type" hint={RELATIONS.find((r) => r.value === relation)?.hint}>
          <select className="select" value={relation} onChange={(e) => setRelation(e.target.value as LinkRelation)}>
            {RELATIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Show only">
          <select className="select" value={kind} onChange={(e) => setKind(e.target.value as '' | LinkKind)}>
            <option value="">Everything</option>
            <option value="activity">Activities</option>
            <option value="reel">Reels</option>
            <option value="course">Courses</option>
            <option value="path">Learning paths</option>
          </select>
        </Field>
      </div>
      {picked ? (
        <div className="list-row">
          <div className="grow">
            <EndLine e={picked} />
          </div>
          <button type="button" className="btn ghost sm" onClick={() => setPicked(null)}>
            Change
          </button>
        </div>
      ) : (
        <Field label="Link to">
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title" autoFocus />
          <div className="stack" style={{ gap: 2, maxHeight: 220, overflowY: 'auto', marginTop: 6 }} role="listbox" aria-label="Search results">
            {(results.data ?? [])
              .filter((r) => r.uid !== self)
              .map((r) => (
                <button key={`${r.kind}:${r.uid}`} type="button" role="option" aria-selected={false} className="btn ghost sm" style={{ justifyContent: 'flex-start', textAlign: 'left' }} onClick={() => setPicked(r)}>
                  <EndLine e={r} />
                </button>
              ))}
            {results.data && !results.data.length ? <span className="small muted">Nothing matches “{term}”.</span> : null}
          </div>
        </Field>
      )}
      <Field label="Note (optional)" hint={noteBad ? 'Use plain text, without < or >.' : 'One short line under the suggestion, e.g. “Watch this first if loops feel new”.'}>
        <input className="input" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} aria-invalid={noteBad} />
      </Field>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="btn ghost sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn sm" disabled={!picked || busy || noteBad} onClick={() => picked && onAdd({ source, target: `${picked.kind}:${picked.uid}`, relation, note: note.trim() })}>
          Add link
        </button>
      </div>
    </div>
  )
}
