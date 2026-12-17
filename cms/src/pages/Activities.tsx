import { Copy, Eye, EyeOff, FileText, Link2, ListChecks, Package, Pencil, PlayCircle, Plus, Trash2, Zap, type LucideIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, type Activity, type ActivityType, type NotePart, type NoteSection, type Options, type QualityIssue, type Question, type Taxonomy } from '../api/client'
import { ConnectionsPanel } from '../components/ConnectionsPanel'
import { MetadataPanel } from '../components/MetadataPanel'
import { CustomSection } from '../components/CustomSection'
import { Drawer, DrawerCancel, Empty, Field, FormSection, RowTools, SaveButtons, Seg, Spinner, Status, StringList, SearchBox, StatusTiles } from '../components/ui'
import { BulkBar, DeleteDialog, RowMenu, SelectAllCell, SelectCell } from '../components/list'
import { useEditorUrl, usePublishRows, useSelection } from '../hooks/useListActions'
import { usePublish } from '../hooks/usePublish'
import { useDirtyState } from '../hooks/useDirty'
import { copyLink, move, openRow, plural, byStatus, type StatusFilter } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'
import { useUrlState } from '../hooks/useUrlState'
import { useQuality } from '../hooks/useQuality'
import { FormCoach } from '../components/FormCoach'
import { NeedsAttention, QualityChip } from '../components/Quality'
import { useData } from '../hooks/useData'
import { PageTitle } from '../components/Layout'

const TYPE_PILL = { video: 'blue', quiz: 'purple', notes: 'orange', custom: 'live' } as const
const TYPE_LABEL: Record<ActivityType, string> = { video: 'Video', quiz: 'Quiz', notes: 'Notes', custom: 'Custom bundle' }
const newQuestion = (): Question => ({ kind: 'mcq', prompt: '', code: [], before: '', after: '', options: ['', ''], answer: 0, why: '' })
const blankNote = (): NotePart => ({ kind: 'NOTE', read_time: '5 min', tint: 'blue', sections: [{ heading: '', text: '' }], takeaway: '', ai: ['', ''] })
const blank: Partial<Activity> = { slug: '', title: '', type: undefined, meta: '', xp: 20, course: null, is_published: false, order: 0, questions: [], video: null, note: null }

/** The type cards a new activity starts from. */
const TYPES: { type: ActivityType; icon: LucideIcon; desc: string; example: string }[] = [
  { type: 'video', icon: PlayCircle, desc: 'A lesson video learners watch in the app. Paste the link from your video host.', example: 'e.g. Photosynthesis in 5 minutes' },
  { type: 'quiz', icon: ListChecks, desc: 'Multiple choice, fill the blank and true / false questions, with an explanation for each.', example: 'e.g. 5 questions on fractions' },
  { type: 'notes', icon: FileText, desc: 'Short reading notes in sections, with a takeaway at the end.', example: 'e.g. Parts of a cell, explained' },
  { type: 'custom', icon: Package, desc: 'A game from the Bundles catalog with your own topic: same game, your questions and words, in every language.', example: 'e.g. Parts of a plant, as a match-the-pairs game' },
]
const startOf = (type: ActivityType): Partial<Activity> => ({
  ...blank,
  type,
  xp: type === 'custom' ? 40 : type === 'quiz' ? 20 : 10,
  questions: type === 'quiz' ? [newQuestion()] : [],
  video: type === 'video' ? { duration: '5:00', video_url: '' } : null,
  note: type === 'notes' ? blankNote() : null,
  custom: type === 'custom' ? { bundle: null, text: {}, payload: {}, game: true } : undefined,
})

/** The second line of a list row: what is inside the activity. */
function summary(a: Activity) {
  if (a.type === 'video') return `${a.video?.duration ?? ''}${a.video?.video_url ? '' : ' · no video link yet'}`
  if (a.type === 'notes') return `${plural(a.note?.sections.length ?? 0, 'section')} · ${a.note?.read_time ?? ''}`
  if (a.type === 'custom') return a.custom?.bundle_info ? `${a.custom.bundle_info.name} v${a.custom.bundle_info.version}` : 'no bundle'
  return plural(a.questions.length, 'question')
}

/** The one result number that fits the kind: finished views, reads, or the average score. */
function result(a: Activity) {
  if (a.type === 'video') return { value: a.stats.completed, title: `${a.stats.views} started, ${a.stats.completed} finished` }
  if (a.type === 'notes') return { value: a.stats.reads, title: 'Learners who read it' }
  return { value: a.stats.avg_score === null ? '—' : `${a.stats.avg_score}%`, title: `Average score over ${plural(a.stats.attempts, 'attempt')}` }
}

function TypePicker({ onPick, onClose }: { onPick: (t: ActivityType) => void; onClose: () => void }) {
  return (
    <Drawer title="New activity" onClose={onClose} footer={<DrawerCancel />} status="Choose a type to start">
      <FormSection title="What kind of activity?" desc="Every activity is made once here, then placed in any section of any course.">
        <div className="type-grid" role="list">
          {TYPES.map(({ type, icon: Icon, desc, example }) => (
            <button key={type} type="button" role="listitem" className="type-card" onClick={() => onPick(type)}>
              <span className={`type-icon ${TYPE_PILL[type]}`}>
                <Icon size={20} aria-hidden />
              </span>
              <b>{TYPE_LABEL[type]}</b>
              <span className="small muted">{desc}</span>
              <span className="small muted" style={{ fontStyle: 'italic' }}>{example}</span>
            </button>
          ))}
        </div>
      </FormSection>
    </Drawer>
  )
}

/**
 * Every activity in one list: videos, quizzes, notes and custom bundle games.
 * Each is made once here and can then be used in any section.
 */
export default function Activities() {
  const canWrite = useCan('content', true)
  const { data, error, reload } = useData<Activity[]>('/cms/activities/')
  const [status, setStatus] = useUrlState<StatusFilter>('status', 'all')
  const [q, setQ] = useUrlState<string>('q', '')
  const [course, setCourse] = useUrlState<string>('course', '')
  const [type, setType] = useUrlState<'' | ActivityType>('type', '')
  const [fix, setFix] = useUrlState<string>('fix', '')
  const quality = useQuality()
  const mustFix = quality.mustIds.activity
  const { data: opts } = useData<Options>('/cms/options/')
  const [editing, setEditing] = useState<Partial<Activity> | null>(null)
  const [deleting, setDeleting] = useState<number[] | null>(null)
  const toast = useToast()
  const navigate = useNavigate()
  const ofType = useMemo(() => (data ?? []).filter((a) => !type || a.type === type), [data, type])
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return byStatus(ofType, status).filter(
      (a) => (!term || `${a.title} ${a.meta} ${a.slug}`.toLowerCase().includes(term)) && (!course || (course === '-' ? !a.course : a.course === course)) && (!fix || mustFix.has(a.id)),
    )
  }, [ofType, q, status, course, fix, mustFix])

  // A new activity opened from /activities/new starts on the type you're looking at, if one is picked.
  useEditorUrl({ base: '/activities', rows: data, current: editing ? editing.id ?? 'new' : null, open: setEditing, openNew: canWrite ? () => setEditing(type ? startOf(type) : blank) : undefined })
  const sel = useSelection(rows.map((a) => a.id))
  const { publish, busy } = usePublishRows<number>((id) => `/cms/activities/${id}/`, reload)
  const liveOf = (ids: number[]) => ids.map((id) => ({ id, live: !!data?.find((x) => x.id === id)?.is_published }))
  const duplicate = async (a: Activity) => {
    try {
      const copy = await api<Activity>('/cms/activities/', {
        method: 'POST',
        body: {
          ...a, id: undefined, uid: undefined, slug: undefined, stats: undefined, sections: undefined, updated: undefined, is_published: false,
          title: `${a.title} (copy)`.slice(0, 80),
          custom: a.custom ? { bundle: a.custom.bundle, text: a.custom.text, payload: a.custom.payload, game: a.custom.game ?? true } : undefined,
        },
      })
      toast('Duplicated as a draft', 'ok', { label: 'Open', run: () => setEditing(copy) })
      reload()
    } catch (x) {
      toast((x as Error).message, 'err')
    }
  }

  const count = (t: ActivityType) => (data ?? []).filter((a) => a.type === t).length

  return (
    <>
      <div className="page-head">
        <PageTitle desc="Videos, quizzes, notes and custom games. Make each one here, then use it in any section of any course.">Activities</PageTitle>
        {canWrite ? (
          <button className="btn" onClick={() => setEditing(type ? startOf(type) : blank)}>
            <Plus size={17} /> New {type ? TYPE_LABEL[type].toLowerCase() : 'activity'}
          </button>
        ) : null}
      </div>
      <div className="list-toolbar">
        <Seg
          value={type}
          onChange={setType}
          label="Type"
          options={[
            { value: '', label: `All${data ? ` · ${data.length}` : ''}` },
            ...TYPES.map((t) => ({ value: t.type, label: `${TYPE_LABEL[t.type]}${data ? ` · ${count(t.type)}` : ''}` })),
          ]}
        />
      </div>
      {ofType.length ? (
        <>
          <StatusTiles items={ofType} value={status} onChange={setStatus} extra={[
              { label: 'Needs fixing', value: quality.report ? ofType.filter((a) => mustFix.has(a.id)).length : '…', title: 'Learners see something empty or broken. Click to show only these.', onClick: () => setFix(fix ? '' : '1'), pressed: !!fix, tone: 'must' },
              { label: 'Not in a section', value: ofType.filter((a) => !a.sections).length, title: 'Learners only find these in a course’s Activities tab' },
            ]}
          />
          <div className="list-toolbar">
            <SearchBox value={q} onChange={setQ} placeholder={`Search ${type ? TYPE_LABEL[type].toLowerCase() : 'activities'}`} />
            <select className="select" style={{ width: 210 }} value={course} onChange={(e) => setCourse(e.target.value)} aria-label="Course">
              <option value="">All courses</option>
              <option value="-">No course</option>
              {opts?.courses.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
        </>
      ) : null}
      {canWrite ? (
        <BulkBar count={sel.count} noun={['activity', 'activities']} busy={busy} onClear={sel.clear} onPublish={(v) => publish(liveOf(sel.ids), v).then(sel.clear)} onDelete={() => setDeleting(sel.ids)} />
      ) : null}
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : ofType.length === 0 ? (
          <Empty icon={<Zap size={30} />} title={type ? `No ${TYPE_LABEL[type].toLowerCase()} activities yet` : 'No activities yet'} />
        ) : rows.length === 0 ? (
          <Empty icon={<Zap size={30} />} title="No activities match" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {canWrite ? <SelectAllCell sel={sel} /> : null}
                  <th>Activity</th>
                  <th className="hide-sm">Type</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Sections</th>
                  <th style={{ textAlign: 'right' }} title="Videos: finished. Notes: reads. Quizzes and games: average score.">Result</th>
                  <th>Status</th>
                  <th className="menu-cell"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const r = result(a)
                  return (
                    <tr key={a.id} {...openRow(() => setEditing(a))} aria-selected={sel.has(a.id) || undefined}>
                      {canWrite ? <SelectCell sel={sel} id={a.id} label={a.title} /> : null}
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {a.title}
                          <QualityChip issues={quality.issues('activity', a.id)} />
                        </div>
                        <div className="small muted">
                          <span className="show-sm">{TYPE_LABEL[a.type]} · </span>
                          {summary(a)}
                          {a.course_title ? ` · ${a.course_title}` : ''}
                        </div>
                      </td>
                      <td className="hide-sm">
                        <span className={`pill ${TYPE_PILL[a.type]}`}>{TYPE_LABEL[a.type]}</span>
                      </td>
                      <td className="num hide-sm" style={{ textAlign: 'right' }}>
                        {a.sections || <span className="muted">—</span>}
                      </td>
                      <td className="num" style={{ textAlign: 'right', fontWeight: 600 }} title={r.title}>
                        {r.value}
                      </td>
                      <td>
                        <Status live={a.is_published} />
                      </td>
                      <RowMenu
                        label={a.title}
                        items={[
                          { label: canWrite ? 'Edit' : 'View', icon: Pencil, onClick: () => setEditing(a) },
                          ...(canWrite
                            ? [
                                { label: 'Duplicate', icon: Copy, onClick: () => duplicate(a) },
                                { label: a.is_published ? 'Unpublish' : 'Publish', icon: a.is_published ? EyeOff : Eye, onClick: () => publish([{ id: a.id, live: a.is_published }], !a.is_published) },
                              ]
                            : []),
                          { label: 'Copy link', icon: Link2, onClick: () => copyLink(`/activities/${a.uid}/edit`, toast) },
                          ...(canWrite ? ['sep' as const, { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleting([a.id]) }] : []),
                        ]}
                      />
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {deleting ? (
        <DeleteDialog
          kind="activity"
          ids={deleting}
          noun={['activity', 'activities']}
          path={(id) => `/cms/activities/${id}/`}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            sel.clear()
            reload()
          }}
        />
      ) : null}
      {editing && !editing.id && !editing.type ? (
        <TypePicker onPick={(t) => setEditing(startOf(t))} onClose={() => setEditing(null)} />
      ) : editing ? (
        <ActivityForm
          key={editing.id ?? `new-${editing.type}`}
          readOnly={!canWrite}
          initial={editing}
          opts={opts}
          issues={quality.report ? quality.issues('activity', editing.id) : null}
          onClose={() => setEditing(null)}
          onChangeType={() => setEditing(blank)}
          onOpenKind={(t) => navigate(`/activities?type=${t}`)}
          onSaved={(saved, close) => {
            // "Save" keeps the editor open; a new activity switches to editing what was created.
            setEditing(close || !saved ? null : saved)
            reload()
          }}
        />
      ) : null}
    </>
  )
}

function ActivityForm({
  initial,
  opts,
  onClose,
  onSaved,
  onChangeType,
  onOpenKind,
  issues,
  readOnly,
}: {
  initial: Partial<Activity>
  opts: Options | null
  /** What this activity still needs (null while the report loads). */
  issues: QualityIssue[] | null
  onClose: () => void
  /** `close` false = "Save" (stay in the editor), true = "Save & close". */
  onSaved: (saved: Activity | null, close: boolean) => void
  /** Back to the type cards (new activities only). */
  onChangeType: () => void
  /** Back to the list, showing only this kind (the breadcrumb's middle level). */
  onOpenKind: (t: ActivityType) => void
  readOnly?: boolean
}) {
  const toast = useToast()
  const [e, setE] = useState<Partial<Activity>>(() => structuredClone(initial))
  const isNew = !e.id
  const { dirty, markClean } = useDirtyState(e)
  const type = (e.type ?? 'quiz') as ActivityType
  const typeInfo = TYPES.find((t) => t.type === type)
  // Set by the custom activity's payload box while its JSON doesn't parse.
  const [payloadErr, setPayloadErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const set = (patch: Partial<Activity>) => setE((x) => ({ ...x, ...patch }))
  // The last saved copy, for Discard.
  const [saved, setSaved] = useState<Partial<Activity>>(() => structuredClone(initial))
  const qs = e.questions ?? []
  const setQ = (i: number, patch: Partial<Question>) => set({ questions: qs.map((q, k) => (k === i ? { ...q, ...patch } : q)) })
  // Topics from Subjects & tags, so each question can say what it checks (a miss then suggests an item on it).
  const { data: taxonomy } = useData<Taxonomy>(type === 'quiz' ? '/cms/taxonomy/' : null)
  const topics = useMemo(
    () => (taxonomy?.subjects ?? []).flatMap((s) => s.topics.flatMap((t) => [{ id: t.id, label: `${s.name} › ${t.name}` }, ...(t.children ?? []).map((c) => ({ id: c.id, label: `${s.name} › ${t.name} › ${c.name}` }))])),
    [taxonomy],
  )
  const video = e.video ?? { duration: '5:00', video_url: '' }
  const setVideo = (patch: Partial<typeof video>) => set({ video: { ...video, ...patch } })
  const note = e.note ?? blankNote()
  const setNote = (patch: Partial<NotePart>) => set({ note: { ...note, ...patch } })

  // What still stops a save, said in the action bar.
  const badQ = type !== 'quiz' ? -1 : qs.findIndex((q) => !q.prompt.trim() || (q.kind !== 'tf' && q.options.filter((o) => o.trim()).length < 2))
  const blocker = !e.title?.trim()
    ? 'Add a title to save.'
    : type === 'custom' && !e.custom?.bundle
      ? 'Pick a bundle from the catalog.'
      : type === 'custom' && payloadErr
        ? payloadErr
        : type === 'quiz' && !qs.length
          ? 'Add at least one question.'
          : badQ >= 0
            ? `Question ${badQ + 1} needs ${!qs[badQ].prompt.trim() ? 'its question text' : 'at least two answers'}.`
            : null
  const canSave = !busy && !blocker

  const cleanNote = (): NotePart => ({
    ...note,
    sections: note.sections
      .filter((s) => s.heading.trim())
      .map((s) => {
        const out: NoteSection = { heading: s.heading.trim() }
        if (s.text?.trim()) out.text = s.text.trim()
        if (s.highlight?.trim()) out.highlight = s.highlight.trim()
        if (s.code?.length) out.code = s.code
        return out
      }),
    ai: note.ai.length === 2 ? note.ai : ['', ''],
  })

  const save = async (close = false) => {
    if (!canSave) return
    setBusy(true)
    setErr(null)
    // Each kind sends only its own part; the server keeps the kind fixed once made.
    const body = {
      ...e,
      stats: undefined,
      sections: undefined,
      course_title: undefined,
      slug: e.slug || undefined, // the server makes it from the title
      video: type === 'video' ? video : undefined,
      note: type === 'notes' ? cleanNote() : undefined,
      custom: type === 'custom' && e.custom ? { bundle: e.custom.bundle, text: e.custom.text, payload: e.custom.payload, game: e.custom.game ?? true } : undefined,
      questions: type === 'quiz' ? qs.map((q) => ({ ...q, options: q.kind === 'tf' ? ['True', 'False'] : q.options.map((o) => o.trim()).filter(Boolean) })) : undefined,
    }
    try {
      const out = await api<Activity>(isNew ? '/cms/activities/' : `/cms/activities/${e.id}/`, { method: isNew ? 'POST' : 'PATCH', body })
      // Keep the editor in step with what the server now holds (slug, live state, edit time).
      const next = { ...e, id: out.id, uid: out.uid, slug: out.slug, custom: out.custom ?? e.custom, updated: out.updated, is_published: out.is_published }
      setE(next)
      toast(isNew ? `${TYPE_LABEL[type]} created` : saved.is_published !== next.is_published ? (next.is_published ? 'Published. Learners can see it now.' : 'Unpublished. Only your team can see it.') : 'Saved')
      markClean(next)
      setSaved(structuredClone(next))
      setSavedAt(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))
      onSaved(out, close)
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const publish = usePublish(!!e.is_published, (v) => set({ is_published: v }), save)
  const discard = () => {
    setE(structuredClone(saved))
    setErr(null)
  }

  return (
    <Drawer
      live={isNew ? undefined : !!saved.is_published}
      crumb={{ label: TYPE_LABEL[type], go: () => onOpenKind(type) }}
      dirty={dirty}
      onSave={canSave ? () => save(false) : undefined}
      readOnly={readOnly}
      title={isNew ? `New ${TYPE_LABEL[type].toLowerCase()}` : e.title}
      onClose={onClose}
      error={err ?? (dirty ? blocker : null)}
      status={savedAt ? `Saved at ${savedAt}` : null}
      footer={<SaveButtons isNew={isNew} busy={busy} canSave={canSave} onSave={save} onDiscard={discard} publish={{ live: !!saved.is_published, onChange: publish }} noun={TYPE_LABEL[type].toLowerCase()} />}
    >
      <FormCoach
        form={type === 'custom' ? 'game' : type}
        uid={e.uid}
        draft={{ title: e.title, duration: e.video?.duration, video_url: e.video?.video_url, sections: e.note?.sections, takeaway: e.note?.takeaway, questions: e.questions, bundle: e.custom?.bundle, translations: e.translations }}
      />
      {!isNew && issues ? <NeedsAttention issues={issues} self={{ kind: 'activity', id: e.id }} /> : null}
      <FormSection
        title="Basics"
        desc={typeInfo?.desc}
        action={
          isNew && !readOnly ? (
            <button type="button" className="btn ghost sm" onClick={onChangeType}>
              Change type
            </button>
          ) : null
        }
      >
        <Field label="Title">
          <input className="input" value={e.title ?? ''} maxLength={80} placeholder={typeInfo?.example} onChange={(x) => set({ title: x.target.value })} />
        </Field>
        <div className="grid grid-2">
          <Field label="Label" hint="The short line under the title in the app">
            <input className="input" value={e.meta ?? ''} placeholder={type === 'quiz' ? `e.g. ${qs.length || 4} Qs · 5 min` : type === 'video' ? `e.g. ${video.duration}` : 'e.g. 5 min'} onChange={(x) => set({ meta: x.target.value })} />
          </Field>
          <Field label="XP" hint="Earned once, when it's finished">
            <input className="input num" type="number" min={0} max={200} value={e.xp ?? 0} onChange={(x) => set({ xp: Number(x.target.value) })} />
          </Field>
        </div>
        <Field label="Course" hint="Linked to a course, it also shows in that course's Activities tab">
          <select className="select" value={e.course ?? ''} onChange={(x) => set({ course: x.target.value || null })}>
            <option value="">No course</option>
            {opts?.courses.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.title}
              </option>
            ))}
          </select>
        </Field>
      </FormSection>

      {type === 'video' ? (
        <FormSection title="Video" desc="Learners watch it in the app; it counts as done when they reach the end.">
          <div className="grid grid-2">
            <Field label="Video link" hint="MP4 or HLS link from your video host">
              <input className="input" value={video.video_url} placeholder="https://…" onChange={(x) => setVideo({ video_url: x.target.value })} />
            </Field>
            <Field label="Length" hint="m:ss">
              <input className="input num" value={video.duration} onChange={(x) => setVideo({ duration: x.target.value })} />
            </Field>
          </div>
        </FormSection>
      ) : type === 'notes' ? (
        <NotesSection note={note} onChange={setNote} />
      ) : type === 'custom' ? (
        <CustomSection value={e.custom ?? { bundle: null, text: {}, payload: {} }} onChange={(c) => set({ custom: c })} onPayloadError={setPayloadErr} readOnly={readOnly} title={e.title ?? ''} />
      ) : (
        <FormSection title={`Questions · ${qs.length}`} desc="Tick the right answer for each. The explanation shows after they answer.">
          {qs.map((q, i) => (
            <div key={i} className="box">
              <div className="box-head">
                <span className="pill purple">Q{i + 1}</span>
                <select className="select" style={{ width: 170 }} value={q.kind} onChange={(x) => setQ(i, { kind: x.target.value as Question['kind'], ...(x.target.value === 'tf' ? { options: ['True', 'False'], answer: 0 } : {}) })} aria-label="Question type">
                  <option value="mcq">Multiple choice</option>
                  <option value="fill">Fill the blank</option>
                  <option value="tf">True / False</option>
                </select>
                <div className="grow" />
                <RowTools
                  label="question"
                  onUp={i ? () => set({ questions: move(qs, i, -1) }) : undefined}
                  onDown={i < qs.length - 1 ? () => set({ questions: move(qs, i, 1) }) : undefined}
                  onDelete={() => set({ questions: qs.filter((_, k) => k !== i) })}
                />
              </div>
              <input className="input" value={q.prompt} placeholder="Question" onChange={(x) => setQ(i, { prompt: x.target.value })} aria-label="Question" />
              {q.kind === 'mcq' ? (
                <details>
                  <summary className="small muted" style={{ cursor: 'pointer' }}>
                    Code or formula {q.code.length ? `· ${q.code.length} lines` : '(optional)'}
                  </summary>
                  <div style={{ marginTop: 8 }}>
                    <StringList mono value={q.code} onChange={(v) => setQ(i, { code: v })} addLabel="Add line" />
                  </div>
                </details>
              ) : null}
              {q.kind === 'fill' ? (
                <div className="row">
                  <input className="input" value={q.before} placeholder="Text before the blank" onChange={(x) => setQ(i, { before: x.target.value })} aria-label="Before the blank" />
                  <span className="pill draft">___</span>
                  <input className="input" value={q.after} placeholder="Text after the blank" onChange={(x) => setQ(i, { after: x.target.value })} aria-label="After the blank" />
                </div>
              ) : null}
              <div className="stack" style={{ gap: 8 }} role="radiogroup" aria-label="Answers">
                {(q.kind === 'tf' ? ['True', 'False'] : q.options).map((o, k) => (
                  <div className="list-row" key={k}>
                    <input type="radio" name={`q${i}`} checked={q.answer === k} onChange={() => setQ(i, { answer: k })} aria-label={`Answer ${k + 1} is right`} />
                    {q.kind === 'tf' ? (
                      <span style={{ fontWeight: 600 }}>{o}</span>
                    ) : (
                      <>
                        <input className="input" value={o} placeholder={`Answer ${k + 1}`} onChange={(x) => setQ(i, { options: q.options.map((y, j) => (j === k ? x.target.value : y)) })} />
                        <RowTools label="answer" onDelete={() => setQ(i, { options: q.options.filter((_, j) => j !== k), answer: q.answer >= k && q.answer > 0 ? q.answer - 1 : q.answer })} />
                      </>
                    )}
                  </div>
                ))}
                {q.kind !== 'tf' && q.options.length < 5 ? (
                  <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setQ(i, { options: [...q.options, ''] })}>
                    <Plus size={15} /> Add answer
                  </button>
                ) : null}
              </div>
              <input className="input" value={q.why} placeholder="Why it's right (shown after answering)" onChange={(x) => setQ(i, { why: x.target.value })} aria-label="Explanation" />
              {topics.length ? (
                <select className="select" value={q.topic ?? ''} onChange={(x) => setQ(i, { topic: x.target.value ? Number(x.target.value) : null })} aria-label={`Topic of question ${i + 1}`}>
                  <option value="">Topic (optional): what this question checks</option>
                  {topics.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              ) : null}
            </div>
          ))}
          <button type="button" className="btn outline" style={{ justifySelf: 'start' }} onClick={() => set({ questions: [...qs, newQuestion()] })}>
            <Plus size={16} /> Add question
          </button>
        </FormSection>
      )}
      <MetadataPanel kind="activity" uid={e.uid} readOnly={readOnly} />
      <ConnectionsPanel kind="activity" uid={e.uid} type={type} readOnly={readOnly} />
    </Drawer>
  )
}

/** The reading part of a notes activity: its look, sections, takeaway and the two "Ask AI" answers. */
function NotesSection({ note, onChange }: { note: NotePart; onChange: (patch: Partial<NotePart>) => void }) {
  const sections = note.sections
  const setS = (i: number, p: Partial<NoteSection>) => onChange({ sections: sections.map((s, k) => (k === i ? { ...s, ...p } : s)) })
  const ai = note.ai.length === 2 ? note.ai : ['', '']
  return (
    <>
      <FormSection title="Notes" desc="Short sections learners read in order. Only sections with a heading are saved.">
        <div className="grid grid-3">
          <Field label="Kind">
            <select className="select" value={note.kind} onChange={(x) => onChange({ kind: x.target.value })}>
              <option value="NOTE">Note</option>
              <option value="PDF">PDF</option>
              <option value="SLIDES">Slides</option>
            </select>
          </Field>
          <Field label="Colour">
            <select className="select" value={note.tint} onChange={(x) => onChange({ tint: x.target.value })}>
              <option value="blue">Blue</option>
              <option value="orange">Orange</option>
              <option value="purple">Purple</option>
            </select>
          </Field>
          <Field label="Read time">
            <input className="input" value={note.read_time} onChange={(x) => onChange({ read_time: x.target.value })} />
          </Field>
        </div>
        {sections.map((s, i) => (
          <div key={i} className="box">
            <div className="box-head">
              <input className="input grow" value={s.heading} placeholder="Heading" onChange={(x) => setS(i, { heading: x.target.value })} aria-label={`Section ${i + 1} heading`} />
              <RowTools
                label="section"
                onUp={i ? () => onChange({ sections: move(sections, i, -1) }) : undefined}
                onDown={i < sections.length - 1 ? () => onChange({ sections: move(sections, i, 1) }) : undefined}
                onDelete={() => onChange({ sections: sections.filter((_, k) => k !== i) })}
              />
            </div>
            <textarea className="textarea" style={{ minHeight: 64 }} value={s.text ?? ''} placeholder="Text" onChange={(x) => setS(i, { text: x.target.value })} aria-label={`Section ${i + 1} text`} />
            <input className="input" value={s.highlight ?? ''} placeholder="Highlight (optional)" onChange={(x) => setS(i, { highlight: x.target.value })} aria-label={`Section ${i + 1} highlight`} />
            <details>
              <summary className="small muted" style={{ cursor: 'pointer' }}>
                Code or formula {s.code?.length ? `· ${s.code.length} lines` : '(optional)'}
              </summary>
              <div style={{ marginTop: 8 }}>
                <StringList mono value={s.code ?? []} onChange={(v) => setS(i, { code: v })} addLabel="Add line" />
              </div>
            </details>
          </div>
        ))}
        <button type="button" className="btn outline" style={{ justifySelf: 'start' }} onClick={() => onChange({ sections: [...sections, { heading: '', text: '' }] })}>
          <Plus size={16} /> Add section
        </button>
        <Field label="Takeaway" hint="One line learners remember">
          <input className="input" value={note.takeaway} onChange={(x) => onChange({ takeaway: x.target.value })} />
        </Field>
      </FormSection>
      <FormSection title="Ask AI answers" desc="Ready answers for the two buttons under the notes.">
        <Field label="Explain simply">
          <textarea className="textarea" style={{ minHeight: 64 }} value={ai[0]} onChange={(x) => onChange({ ai: [x.target.value, ai[1]] })} />
        </Field>
        <Field label="Show an example">
          <textarea className="textarea" style={{ minHeight: 64 }} value={ai[1]} onChange={(x) => onChange({ ai: [ai[0], x.target.value] })} />
        </Field>
      </FormSection>
    </>
  )
}
