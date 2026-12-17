import { Layers, Link2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { api, type Options, type SectionRow } from '../api/client'
import { SectionItems } from '../components/SectionItems'
import { SectionRules } from '../components/LessonRules'
import { Drawer, Empty, Field, FormSection, SaveButtons, SearchBox, Spinner } from '../components/ui'
import { BulkBar, DeleteDialog, RowMenu, SelectAllCell, SelectCell } from '../components/list'
import { useEditorUrl, useSelection } from '../hooks/useListActions'
import { PageTitle } from '../components/Layout'
import { useData } from '../hooks/useData'
import { useDirtyState } from '../hooks/useDirty'
import { useUrlState } from '../hooks/useUrlState'
import { useQuality, type Quality } from '../hooks/useQuality'
import { FormCoach } from '../components/FormCoach'
import { NeedsAttention, QualityChip } from '../components/Quality'
import { copyLink, openRow } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'

/**
 * The catalog of sections. A section is a titled group of activities; any number of courses can use it.
 * Here staff name a section, pick the courses that use it and put its activities in order.
 */
export default function Sections() {
  const canWrite = useCan('content', true)
  const [q, setQ] = useUrlState<string>('q', '')
  const [use, setUse] = useUrlState<'all' | 'used' | 'unused'>('use', 'all')
  const quality = useQuality()
  const { data, error, reload } = useData<SectionRow[] | { results: SectionRow[] }>(`/cms/sections/?${new URLSearchParams({ ...(q ? { q } : {}), ...(use === 'unused' ? { unused: '1' } : {}) })}`)
  const rows = (Array.isArray(data) ? data : data?.results ?? []).filter((s) => use !== 'used' || (s.courses?.length ?? 0) > 0)
  const [editing, setEditing] = useState<Partial<SectionRow> | null>(null)
  const toast = useToast()
  const [deleting, setDeleting] = useState<number[] | null>(null)
  const sel = useSelection(rows.map((s) => s.id))
  useEditorUrl({ base: '/sections', rows: data ? rows : null, current: editing ? editing.id ?? 'new' : null, open: setEditing, openNew: canWrite ? () => setEditing({ title: '' }) : undefined })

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
      {canWrite ? <BulkBar count={sel.count} noun={['section', 'sections']} onClear={sel.clear} onDelete={() => setDeleting(sel.ids)} /> : null}
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : rows.length === 0 ? (
          <Empty icon={<Layers size={30} />} title={q || use !== 'all' ? 'No sections match' : 'No sections yet'} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {canWrite ? <SelectAllCell sel={sel} /> : null}
                  <th>Section</th>
                  <th style={{ textAlign: 'right' }}>Activities</th>
                  <th>Used in</th>
                  <th className="hide-sm">Last changed</th>
                  <th className="menu-cell"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} {...openRow(() => setEditing(s))} aria-selected={sel.has(s.id) || undefined}>
                    {canWrite ? <SelectCell sel={sel} id={s.id} label={s.title} /> : null}
                    <td>
                      <b className="truncate">{s.title}</b>
                      <QualityChip issues={quality.issues('section', s.id)} />
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>{s.item_count}</td>
                    <td>
                      {s.courses?.length ? (
                        <span className="small">{s.courses.slice(0, 2).map((c) => c.title).join(', ')}{s.courses.length > 2 ? ` +${s.courses.length - 2}` : ''}</span>
                      ) : (
                        <span className="small muted">Not in a course</span>
                      )}
                    </td>
                    <td className="hide-sm small muted">{s.updated_by_name ?? '—'}</td>
                    <RowMenu
                      label={s.title}
                      items={[
                        { label: canWrite ? 'Edit' : 'View', icon: Pencil, onClick: () => setEditing(s) },
                        { label: 'Copy link', icon: Link2, onClick: () => copyLink(`/sections/${s.uid}/edit`, toast) },
                        ...(canWrite ? ['sep' as const, { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleting([s.id]) }] : []),
                      ]}
                    />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {deleting ? (
        <DeleteDialog
          kind="section"
          ids={deleting}
          noun={['section', 'sections']}
          path={(id) => `/cms/sections/${id}/`}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            sel.clear()
            reload()
          }}
        />
      ) : null}
      {editing ? (
        <SectionForm
          key={editing.id ?? 'new'}
          initial={editing}
          quality={quality.report ? quality : null}
          readOnly={!canWrite}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            setEditing(next)
            reload()
          }}
        />
      ) : null}
    </>
  )
}

function SectionForm({ initial, quality, readOnly, onClose, onSaved }: { initial: Partial<SectionRow>; quality: Quality | null; readOnly: boolean; onClose: () => void; onSaved: (next: SectionRow | null) => void }) {
  const toast = useToast()
  const isNew = !initial.id
  const { data: opts } = useData<Options>('/cms/options/')
  const start = () => ({
    title: initial.title ?? '',
    available_from: initial.available_from ?? null,
    items: structuredClone(initial.items ?? []),
    course_ids: (initial.courses ?? []).map((c) => c.id),
  })
  const [f, setF] = useState(start)
  const { dirty, markClean } = useDirtyState(f)
  const [saved, setSaved] = useState(start)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }))
  const blocker = !f.title.trim() ? 'Add a title to save.' : null
  const choices = f.items.filter((l) => l.id).map((l) => ({ id: l.id as number, label: l.title || 'Untitled' }))
  const courses = opts?.courses ?? []
  const dropped = (initial.courses ?? []).filter((c) => !f.course_ids.includes(c.id))

  const save = async (close = false) => {
    if (busy || blocker) return
    setBusy(true)
    setErr(null)
    try {
      const out = await api<SectionRow>(isNew ? '/cms/sections/' : `/cms/sections/${initial.id}/`, {
        method: isNew ? 'POST' : 'PATCH',
        body: {
          title: f.title.trim(),
          available_from: f.available_from,
          course_ids: f.course_ids,
          // Each placement sends only what it owns; the activity itself is edited on the Activities page.
          items: f.items.map(({ id, activity, available_from, required_item, required_min_score }) => ({ id, activity, available_from, required_item, required_min_score })),
          ...(isNew ? {} : { updated: initial.updated }),
        },
      })
      toast(isNew ? 'Section created' : 'Section saved')
      markClean(f)
      setSaved(structuredClone(f))
      onSaved(close || !out ? null : out)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      title={isNew ? 'New section' : f.title || 'Section'}
      onClose={onClose}
      readOnly={readOnly}
      dirty={dirty}
      onSave={blocker ? undefined : () => save(false)}
      error={err ?? (dirty ? blocker : null)}
      footer={<SaveButtons isNew={isNew} busy={busy} canSave={!busy && !blocker} onSave={save} onDiscard={() => setF(structuredClone(saved))} noun="section" />}
    >
      <FormCoach form="section" uid={initial.uid} draft={{ title: f.title }} />
      {!isNew && quality ? (
        // The section's own problems, then those of the activities in it.
        <NeedsAttention issues={[...quality.issues('section', initial.id), ...f.items.flatMap((l) => quality.issues('activity', l.activity))]} self={{ kind: 'section', id: initial.id }} />
      ) : null}
      <FormSection title="Section" desc="A titled group of activities, e.g. “Fractions” or “Loops”.">
        <Field label="Title">
          <input className="input" value={f.title} maxLength={120} placeholder="e.g. Introduction to fractions" disabled={readOnly} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <SectionRules section={{ title: f.title, items: f.items, available_from: f.available_from }} onChange={(p) => set({ available_from: p.available_from ?? null })} disabled={readOnly} />
      </FormSection>

      <FormSection title={`Courses · ${f.course_ids.length}`} desc="Tick every course that should show this section. It is added at the end of a course; reorder it from the course. A change here shows in all of them.">
        {!courses.length ? <Spinner /> : (
          <div className="stack" style={{ gap: 4 }} role="group" aria-label="Courses that use this section">
            {courses.map((c) => (
              <label key={c.id} className="list-row click" style={{ gap: 10 }}>
                <input
                  type="checkbox"
                  checked={f.course_ids.includes(c.id)}
                  disabled={readOnly}
                  onChange={(e) => set({ course_ids: e.target.checked ? [...f.course_ids, c.id] : f.course_ids.filter((x) => x !== c.id) })}
                />
                <span className="grow">{c.title}</span>
              </label>
            ))}
          </div>
        )}
        {dropped.length ? (
          <div className="box warn small">
            Saving takes it out of {dropped.map((c) => `“${c.title}”`).join(', ')}. Learners there stop seeing these activities; their progress is kept if you add it back.
          </div>
        ) : null}
      </FormSection>

      <FormSection title={`Activities · ${f.items.length}`} desc="In the order learners meet them. Use the lock to add an opening date or an activity to finish first.">
        <SectionItems items={f.items} onChange={(items) => set({ items })} library={opts?.activities ?? []} choices={choices} readOnly={readOnly} />
      </FormSection>

    </Drawer>
  )
}
