import { FileText, Plus } from 'lucide-react'
import { useState } from 'react'
import { api, type Note, type Options } from '../api/client'
import { Confirm, Drawer, DrawerCancel, Empty, Field, RowTools, Spinner, Status, StringList, PublishPanel, StatusTabs } from '../components/ui'
import { useDirty } from '../hooks/useDirty'
import { move, openRow, slugify, byStatus, type StatusFilter } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'
import { useData } from '../hooks/useData'
import { PageTitle } from '../components/Layout'

type Section = Note['sections'][number]
const TINT = { blue: 'blue', orange: 'orange', purple: 'purple' } as const

export default function Notes({ embedded = false }: { /** Shown inside the Activities page, which supplies the title. */ embedded?: boolean }) {
  const canWrite = useCan('content', true)
  const { data, error, reload } = useData<Note[]>('/cms/notes/')
  const [status, setStatus] = useState<StatusFilter>('all')
  const { data: opts } = useData<Options>('/cms/options/')
  const [editing, setEditing] = useState<Partial<Note> | null>(null)

  return (
    <>
      <div className="page-head">
        {embedded ? <div /> : <PageTitle>Notes</PageTitle>}
        {canWrite ? (
          <button
            className="btn"
            onClick={() =>
              setEditing({ slug: '', title: '', kind: 'NOTE', meta: '', read_time: '3 min', tint: 'blue', course: null, sections: [{ heading: '', text: '' }], takeaway: '', ai: ['', ''], is_published: false, order: 0 })
            }
          >
            <Plus size={17} /> New note
          </button>
        ) : null}
      </div>
      {data && data.length ? <StatusTabs items={data} value={status} onChange={setStatus} /> : null}
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty icon={<FileText size={30} />} title="No notes yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Note</th>
                  <th>Kind</th>
                  <th style={{ textAlign: 'right' }}>Reads</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {byStatus(data, status).map((n) => (
                  <tr key={n.id} {...openRow(() => setEditing(n))}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{n.title}</div>
                      <div className="small muted">
                        {n.meta} · {n.read_time} read
                      </div>
                    </td>
                    <td>
                      <span className={`pill ${TINT[n.tint as keyof typeof TINT] ?? 'blue'}`}>{n.kind}</span>
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>
                      {n.reads}
                    </td>
                    <td>
                      <Status live={n.is_published} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing ? <NoteForm readOnly={!canWrite} initial={editing} opts={opts} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), reload())} /> : null}
    </>
  )
}

function NoteForm({ initial, opts, onClose, onSaved, readOnly }: { initial: Partial<Note>; opts: Options | null; onClose: () => void; onSaved: () => void; readOnly?: boolean }) {
  const toast = useToast()
  const isNew = !initial.id
  const [n, setN] = useState<Partial<Note>>(structuredClone(initial))
  const dirty = useDirty(n)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const set = (p: Partial<Note>) => setN((x) => ({ ...x, ...p }))
  const sections = n.sections ?? []
  const setS = (i: number, p: Partial<Section>) => set({ sections: sections.map((s, k) => (k === i ? { ...s, ...p } : s)) })
  const ai = n.ai?.length === 2 ? n.ai : ['', '']

  const save = async () => {
    setBusy(true)
    setErr(null)
    const clean = sections
      .filter((s) => s.heading.trim())
      .map((s) => {
        const out: Section = { heading: s.heading.trim() }
        if (s.text?.trim()) out.text = s.text.trim()
        if (s.highlight?.trim()) out.highlight = s.highlight.trim()
        if (s.code?.length) out.code = s.code
        return out
      })
    try {
      await api(isNew ? '/cms/notes/' : `/cms/notes/${n.id}/`, { method: isNew ? 'POST' : 'PATCH', body: { ...n, slug: n.slug || slugify(n.title ?? ''), sections: clean, ai } })
      toast('Note saved')
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const canSave = !(busy || !n.title?.trim())
  return (
    <Drawer
      aside={<PublishPanel live={!!n.is_published} onChange={(v) => set({ is_published: v })} meta={[{ label: 'ID', value: <span className="mono">{n.slug || 'Made from the title'}</span> }]} />}
      dirty={dirty}
      onSave={canSave ? save : undefined}
      readOnly={readOnly}
      title={isNew ? 'New note' : n.title}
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
            {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <Field label="Title">
        <input className="input" value={n.title} onChange={(e) => set({ title: e.target.value, ...(isNew ? { slug: slugify(e.target.value) } : {}) })} />
      </Field>
      <div className="grid grid-3">
        <Field label="Kind">
          <select className="select" value={n.kind} onChange={(e) => set({ kind: e.target.value })}>
            <option value="NOTE">Note</option>
            <option value="PDF">PDF</option>
            <option value="SLIDES">Slides</option>
          </select>
        </Field>
        <Field label="Colour">
          <select className="select" value={n.tint} onChange={(e) => set({ tint: e.target.value })}>
            <option value="blue">Blue</option>
            <option value="orange">Orange</option>
            <option value="purple">Purple</option>
          </select>
        </Field>
        <Field label="Read time">
          <input className="input" value={n.read_time} onChange={(e) => set({ read_time: e.target.value })} />
        </Field>
        <Field label="Label" hint="e.g. C++ · 4 pages">
          <input className="input" value={n.meta} onChange={(e) => set({ meta: e.target.value })} />
        </Field>
        <Field label="Course">
          <select className="select" value={n.course ?? ''} onChange={(e) => set({ course: e.target.value || null })}>
            <option value="">None</option>
            {opts?.courses.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="ID" hint={n.id ? 'Fixed once created · the app links to it' : 'Leave empty to make one from the title'}>
          <input className="input mono" value={n.slug} readOnly={!!n.id} placeholder={slugify(n.title ?? '') || 'auto'} onChange={(e) => set({ slug: slugify(e.target.value) })} />
        </Field>
      </div>

      <h3 className="section-title">Sections</h3>
      {sections.map((s, i) => (
        <div key={i} className="box">
          <div className="box-head">
            <input className="input grow" value={s.heading} placeholder="Heading" onChange={(e) => setS(i, { heading: e.target.value })} aria-label="Heading" />
            <RowTools label="section" onUp={i ? () => set({ sections: move(sections, i, -1) }) : undefined} onDelete={() => set({ sections: sections.filter((_, k) => k !== i) })} />
          </div>
          <textarea className="textarea" style={{ minHeight: 64 }} value={s.text ?? ''} placeholder="Text" onChange={(e) => setS(i, { text: e.target.value })} aria-label="Text" />
          <input className="input" value={s.highlight ?? ''} placeholder="Highlight (optional)" onChange={(e) => setS(i, { highlight: e.target.value })} aria-label="Highlight" />
          <details>
            <summary className="small muted" style={{ cursor: 'pointer' }}>
              Code {s.code?.length ? `· ${s.code.length} lines` : '(optional)'}
            </summary>
            <div style={{ marginTop: 8 }}>
              <StringList mono value={s.code ?? []} onChange={(v) => setS(i, { code: v })} addLabel="Add line" />
            </div>
          </details>
        </div>
      ))}
      <button type="button" className="btn outline" style={{ alignSelf: 'flex-start' }} onClick={() => set({ sections: [...sections, { heading: '', text: '' }] })}>
        <Plus size={16} /> Add section
      </button>
      <Field label="Takeaway">
        <input className="input" value={n.takeaway} onChange={(e) => set({ takeaway: e.target.value })} />
      </Field>
      <h3 className="section-title">Ask AI answers</h3>
      <Field label="Explain simply">
        <textarea className="textarea" style={{ minHeight: 64 }} value={ai[0]} onChange={(e) => set({ ai: [e.target.value, ai[1]] })} />
      </Field>
      <Field label="Show an example">
        <textarea className="textarea" style={{ minHeight: 64 }} value={ai[1]} onChange={(e) => set({ ai: [ai[0], e.target.value] })} />
      </Field>
      {err ? <div className="error-box">{err}</div> : null}
      {confirm ? (
        <Confirm
          title="Delete this note?"
          onNo={() => setConfirm(false)}
          onYes={async () => {
            await api(`/cms/notes/${n.id}/`, { method: 'DELETE' })
            toast('Note deleted')
            onSaved()
          }}
        />
      ) : null}
    </Drawer>
  )
}
