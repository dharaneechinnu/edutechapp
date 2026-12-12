import { Copy, Layers, Plus } from 'lucide-react'
import { useState } from 'react'
import { api, type SectionRow } from '../api/client'
import { Confirm, Drawer, DrawerCancel, Empty, Field, FormSection, SearchBox, Spinner } from '../components/ui'
import { PageTitle } from '../components/Layout'
import { useData } from '../hooks/useData'
import { useDirtyState } from '../hooks/useDirty'
import { useUrlState } from '../hooks/useUrlState'
import { openRow, plural } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'

/**
 * The catalog of sections. A section is a titled group of lessons; any number of courses can use it.
 * Lessons are written in the course editor (or here once a section is in a course), so this page is for
 * finding a section, naming it, seeing where it is used and removing it when nothing uses it.
 */
export default function Sections() {
  const canWrite = useCan('content', true)
  const [q, setQ] = useUrlState<string>('q', '')
  const [use, setUse] = useUrlState<'all' | 'used' | 'unused'>('use', 'all')
  const { data, error, reload } = useData<SectionRow[] | { results: SectionRow[] }>(`/cms/sections/?${new URLSearchParams({ ...(q ? { q } : {}), ...(use === 'unused' ? { unused: '1' } : {}) })}`)
  const rows = (Array.isArray(data) ? data : data?.results ?? []).filter((s) => use !== 'used' || (s.courses?.length ?? 0) > 0)
  const [editing, setEditing] = useState<Partial<SectionRow> | null>(null)

  return (
    <>
      <div className="page-head">
        <PageTitle>Sections</PageTitle>
        {canWrite ? (
          <button className="btn" onClick={() => setEditing({ title: '' })}>
            <Plus size={17} /> New section
          </button>
        ) : null}
      </div>
      <div className="list-toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="Search sections" />
        <select className="select" style={{ width: 200 }} value={use} onChange={(e) => setUse(e.target.value as typeof use)} aria-label="Use">
          <option value="all">All sections</option>
          <option value="used">In a course</option>
          <option value="unused">Not in any course</option>
        </select>
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : rows.length === 0 ? (
          <Empty icon={<Layers size={30} />} title={q || use !== 'all' ? 'No sections match' : 'No sections yet'} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Section</th>
                  <th style={{ textAlign: 'right' }}>Lessons</th>
                  <th>Used in</th>
                  <th className="hide-sm">Last changed</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} {...openRow(() => setEditing(s))}>
                    <td><b className="truncate">{s.title}</b></td>
                    <td className="num" style={{ textAlign: 'right' }}>{s.lesson_count}</td>
                    <td>
                      {s.courses?.length ? (
                        <span className="small">{s.courses.slice(0, 2).map((c) => c.title).join(', ')}{s.courses.length > 2 ? ` +${s.courses.length - 2}` : ''}</span>
                      ) : (
                        <span className="small muted">Not in a course</span>
                      )}
                    </td>
                    <td className="hide-sm small muted">{s.updated_by_name ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing ? (
        <SectionForm
          key={editing.id ?? 'new'}
          initial={editing}
          readOnly={!canWrite}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
        />
      ) : null}
    </>
  )
}

function SectionForm({ initial, readOnly, onClose, onSaved }: { initial: Partial<SectionRow>; readOnly: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const isNew = !initial.id
  const [title, setTitle] = useState(initial.title ?? '')
  const { dirty } = useDirtyState(title)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const used = initial.courses ?? []
  const blocker = !title.trim() ? 'Add a title to continue.' : null

  const save = async () => {
    if (busy || blocker) return
    setBusy(true)
    setErr(null)
    try {
      await api(isNew ? '/cms/sections/' : `/cms/sections/${initial.id}/`, {
        method: isNew ? 'POST' : 'PATCH',
        body: isNew ? { title: title.trim() } : { title: title.trim(), updated: initial.updated },
      })
      toast(isNew ? 'Section created' : 'Section saved')
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  const remove = async () => {
    setConfirm(false)
    setBusy(true)
    try {
      await api(`/cms/sections/${initial.id}/`, { method: 'DELETE' })
      toast('Section deleted')
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Drawer
      title={isNew ? 'New section' : initial.title || 'Section'}
      onClose={onClose}
      readOnly={readOnly}
      dirty={dirty}
      onSave={blocker ? undefined : save}
      error={err ?? (dirty ? blocker : null)}
      footer={
        <>
          <DrawerCancel />
          {!isNew && !readOnly ? (
            <button className="btn danger" onClick={() => setConfirm(true)} disabled={busy || used.length > 0} title={used.length ? 'Take it out of its courses first' : undefined}>
              Delete
            </button>
          ) : null}
          {!readOnly ? (
            <button className="btn" onClick={save} disabled={busy || !!blocker}>
              {busy ? 'Saving…' : isNew ? 'Create section' : 'Save'}
            </button>
          ) : null}
        </>
      }
    >
      <FormSection title="Section" desc="A group of lessons. Add it to as many courses as you like; a change shows in all of them.">
        <Field label="Title">
          <input className="input" value={title} maxLength={120} disabled={readOnly} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        {initial.uid ? (
          <Field label="Permanent ID" hint="Never changes, even if the title does. Use it to refer to this section.">
            <div className="row" style={{ gap: 8 }}>
              <span className="mono small truncate">{initial.uid}</span>
              <button type="button" className="icon-btn" aria-label="Copy the ID" onClick={() => navigator.clipboard?.writeText(initial.uid ?? '').then(() => toast('ID copied'))}>
                <Copy size={14} />
              </button>
            </div>
          </Field>
        ) : null}
      </FormSection>
      {!isNew ? (
        <FormSection title="Where it is used" desc={`${plural(initial.lesson_count ?? 0, 'lesson')}. Edit the lessons from the course that uses this section.`}>
          {used.length ? (
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
              {used.map((c) => (
                <li key={c.id}>{c.title}</li>
              ))}
            </ul>
          ) : (
            <div className="small muted">No course uses it yet. Open a course and choose “Use an existing section”.</div>
          )}
        </FormSection>
      ) : null}
      {confirm ? <Confirm title={`Delete “${initial.title}”?`} text="Its lessons are deleted with it. No course uses it, so no learner is affected." onYes={remove} onNo={() => setConfirm(false)} /> : null}
    </Drawer>
  )
}
