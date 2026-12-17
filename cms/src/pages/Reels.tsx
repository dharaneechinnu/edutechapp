import { Bookmark, CheckCircle2, Eye, EyeOff, Film, Link2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { api, type Options, type QualityIssue, type Reel } from '../api/client'
import { Counts, Drawer, Empty, Field, FormSection, SaveButtons, RowTools, SearchBox, Seg, Spinner, Status, StatusTiles } from '../components/ui'
import { BulkBar, DeleteDialog, RowMenu, SelectAllCell, SelectCell } from '../components/list'
import { useEditorUrl, usePublishRows, useSelection } from '../hooks/useListActions'
import { usePublish } from '../hooks/usePublish'
import { useDirtyState } from '../hooks/useDirty'
import { ConnectionsPanel } from '../components/ConnectionsPanel'
import { MetadataPanel } from '../components/MetadataPanel'
import { ReelPreview } from '../components/ReelPreview'
import { VideoField } from '../components/VideoField'
import { copyLink, openRow, byStatus, type StatusFilter } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'
import { useUrlState } from '../hooks/useUrlState'
import { useQuality } from '../hooks/useQuality'
import { FormCoach } from '../components/FormCoach'
import { NeedsAttention, QualityChip } from '../components/Quality'
import { useData } from '../hooks/useData'
import { PageTitle } from '../components/Layout'
import { ReelAnalytics } from '../components/ReelAnalytics'

type Sort = 'new' | 'views' | 'likes' | 'comments'
const blank = (course = ''): Partial<Reel> => ({
  slug: '',
  course,
  topic: '',
  title: '',
  description: '',
  duration: '0:45',
  video_url: '',
  quiz_question: '',
  quiz_options: ['', ''],
  quiz_answer: 0,
  quiz_why: '',
  is_published: false,
})

export default function Reels() {
  const canWrite = useCan('content', true)
  const [sort, setSort] = useUrlState<Sort>('sort', 'new')
  const [q, setQ] = useUrlState<string>('q', '')
  const [course, setCourse] = useUrlState<string>('course', '')
  const [editing, setEditing] = useState<Partial<Reel> | null>(null)
  const params = new URLSearchParams({ sort: sort === 'new' ? '' : sort, ...(course ? { course__slug: course } : {}) })
  const { data, error, reload } = useData<Reel[]>(`/cms/reels/?${params}`)
  const { data: opts } = useData<Options>('/cms/options/')

  const [status, setStatus] = useUrlState<StatusFilter>('status', 'all')
  const [fix, setFix] = useUrlState<string>('fix', '')
  const quality = useQuality()
  const mustFix = quality.mustIds.reel
  const [tab, setTab] = useUrlState<'list' | 'analytics'>('view', 'list')
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return byStatus(data ?? [], status).filter((r) => (!term || `${r.title} ${r.topic} ${r.course_title}`.toLowerCase().includes(term)) && (!fix || mustFix.has(r.id)))
  }, [data, q, status, fix, mustFix])

  const toast = useToast()
  const [deleting, setDeleting] = useState<number[] | null>(null)
  useEditorUrl({ base: '/reels', rows: data, current: editing ? editing.id ?? 'new' : null, open: setEditing, openNew: canWrite ? () => setEditing(blank(opts?.courses[0]?.slug)) : undefined })
  const sel = useSelection(rows.map((r) => r.id))
  const { publish, busy: publishing } = usePublishRows<number>((id) => `/cms/reels/${id}/`, reload)
  const liveOf = (ids: number[]) => ids.map((id) => ({ id, live: !!data?.find((x) => x.id === id)?.is_published }))


  return (
    <>
      <div className="page-head">
        <PageTitle>Reels</PageTitle>
        {canWrite ? (
        <button className="btn" onClick={() => setEditing(blank(opts?.courses[0]?.slug))}>
          <Plus size={17} /> New reel
        </button>
        ) : null}
      </div>

      <div className="tabs" role="tablist" aria-label="Reels view">
        <button role="tab" className="tab" aria-selected={tab === 'list'} onClick={() => setTab('list')}>
          All reels
        </button>
        <button role="tab" className="tab" aria-selected={tab === 'analytics'} onClick={() => setTab('analytics')}>
          Analytics
        </button>
      </div>
      {tab === 'analytics' ? (
        <ReelAnalytics onOpen={(slug) => { const r = data?.find((x) => x.slug === slug); if (r) setEditing(r) }} />
      ) : (
        <>
      {data && data.length ? (
        <StatusTiles
          items={data}
          value={status}
          onChange={setStatus}
          extra={[
            { label: 'Needs fixing', value: quality.report ? data.filter((r) => mustFix.has(r.id)).length : '…', title: 'Learners see something empty or broken. Click to show only these.', onClick: () => setFix(fix ? '' : '1'), pressed: !!fix, tone: 'must' },
            { label: 'Likes', value: data.reduce((n, r) => n + r.stats.likes, 0) },
            { label: 'Saves', value: data.reduce((n, r) => n + r.stats.saves, 0) },
          ]}
        />
      ) : null}
      <div className="list-toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="Search reels" />
        <select className="select" style={{ width: 210 }} value={course} onChange={(e) => setCourse(e.target.value)} aria-label="Course">
          <option value="">All courses</option>
          {opts?.courses.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.title}
            </option>
          ))}
        </select>
        <div className="grow" />
        <Seg
          value={sort}
          onChange={setSort}
          options={[
            { value: 'new', label: 'Newest' },
            { value: 'views', label: 'Most viewed' },
            { value: 'likes', label: 'Most liked' },
            { value: 'comments', label: 'Most comments' },
          ]}
        />
      </div>

      {canWrite ? (
        <BulkBar count={sel.count} noun={['reel', 'reels']} busy={publishing} onClear={sel.clear} onPublish={(v) => publish(liveOf(sel.ids), v).then(sel.clear)} onDelete={() => setDeleting(sel.ids)} />
      ) : null}
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : rows.length === 0 ? (
          <Empty icon={<Film size={30} />} title="No reels" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {canWrite ? <SelectAllCell sel={sel} /> : null}
                  <th>Reel</th>
                  <th className="hide-sm" style={{ textAlign: 'right' }} title="Watches of a second or more">Views</th>
                  <th className="hide-sm">Engagement</th>
                  <th className="hide-sm">Saves</th>
                  <th className="hide-sm" title="How many learners got the reel's quick check right">Quiz right</th>
                  <th>Status</th>
                  <th className="menu-cell"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} {...openRow(() => setEditing(r))} aria-selected={sel.has(r.id) || undefined}>
                    {canWrite ? <SelectCell sel={sel} id={r.id} label={r.title} /> : null}
                    <td>
                      <div className="row">
                        {r.cover ? <img className="thumb tall" src={r.cover} alt="" /> : <div className="thumb tall"><Film size={18} /></div>}
                        <div className="grow">
                          <div style={{ fontWeight: 600 }}>
                            {r.title}
                            <QualityChip issues={quality.issues('reel', r.id)} />
                          </div>
                          <div className="small muted clamp2">
                            {r.topic} · {r.duration} · {r.course_title}
                          </div>
                          <div className="show-sm" style={{ marginTop: 4 }}>
                            <Counts likes={r.stats.likes} shares={r.stats.shares} comments={r.stats.comments} />
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }} title={r.stats.views ? `${Math.round((100 * r.stats.completed) / r.stats.views)}% watched to the end` : undefined}>
                      {r.stats.views.toLocaleString()}
                    </td>
                    <td className="hide-sm">
                      <Counts likes={r.stats.likes} shares={r.stats.shares} comments={r.stats.comments} />
                    </td>
                    <td className="hide-sm">
                      <span className="counts num">
                        <span>
                          <Bookmark size={14} /> {r.stats.saves}
                        </span>
                      </span>
                    </td>
                    <td className="hide-sm">
                      {r.stats.answers ? (
                        <span className="counts num" title={`${r.stats.correct} of ${r.stats.answers} correct`}>
                          <span>
                            <CheckCircle2 size={14} /> {Math.round((r.stats.correct / r.stats.answers) * 100)}%
                          </span>
                        </span>
                      ) : (
                        <span className="small muted">{r.quiz_question ? 'No answers yet' : 'No quiz'}</span>
                      )}
                    </td>
                    <td>
                      <Status live={r.is_published} />
                    </td>
                    <RowMenu
                      label={r.title}
                      items={[
                        { label: canWrite ? 'Edit' : 'View', icon: Pencil, onClick: () => setEditing(r) },
                        ...(canWrite ? [{ label: r.is_published ? 'Unpublish' : 'Publish', icon: r.is_published ? EyeOff : Eye, onClick: () => publish([{ id: r.id, live: r.is_published }], !r.is_published) },] : []),
                        { label: 'Copy link', icon: Link2, onClick: () => copyLink(`/reels/${r.uid}/edit`, toast) },
                        ...(canWrite ? ['sep' as const, { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleting([r.id]) }] : []),
                      ]}
                    />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {deleting ? (
        <DeleteDialog
          kind="reel"
          ids={deleting}
          noun={['reel', 'reels']}
          path={(id) => `/cms/reels/${id}/`}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            sel.clear()
            reload()
          }}
        />
      ) : null}
      {editing ? (
        <ReelForm
          key={editing.id ?? 'new'}
          readOnly={!canWrite}
          initial={editing}
          opts={opts}
          issues={quality.report ? quality.issues('reel', editing.id) : null}
          onClose={() => setEditing(null)}
          onSaved={(saved, close) => {
            // "Save" keeps the editor open; a new reel switches to editing what was created.
            setEditing(close || !saved ? null : saved)
            reload()
          }}
        />
      ) : null}
    </>
  )
}

function ReelForm({
  initial,
  opts,
  onClose,
  onSaved,
  issues,
  readOnly,
}: {
  initial: Partial<Reel>
  opts: Options | null
  /** What this reel still needs (null while the report loads). */
  issues: QualityIssue[] | null
  onClose: () => void
  /** `close` false = "Save" (stay in the editor), true = "Save & close". */
  onSaved: (saved: Reel | null, close: boolean) => void
  readOnly?: boolean
}) {
  const toast = useToast()
  const [r, setR] = useState<Partial<Reel>>({ ...initial, quiz_options: initial.quiz_options?.length ? initial.quiz_options : ['', ''] })
  const { dirty, markClean } = useDirtyState(r)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [saved, setSaved] = useState<Partial<Reel>>(() => structuredClone(r))
  const isNew = !initial.id
  const set = (patch: Partial<Reel>) => setR((x) => ({ ...x, ...patch }))
  const opts2 = r.quiz_options ?? []

  // What still stops a save, said in the action bar instead of a silently greyed button.
  const missing = [!r.title?.trim() && 'a title', !r.course && 'a course'].filter(Boolean) as string[]
  const hasQuiz = !!r.quiz_question?.trim()
  const quizProblem = hasQuiz && opts2.filter((o) => o.trim()).length < 2 ? 'The quick check needs at least two answers.' : hasQuiz && !opts2[r.quiz_answer ?? 0]?.trim() ? 'Pick a right answer that has text.' : null
  const liveNoVideo = r.is_published && !r.video_url ? 'Add a video before the reel goes live.' : null
  const blocker = missing.length ? `Add ${missing.join(' and ')} to save.` : quizProblem ?? liveNoVideo
  const canSave = !busy && !blocker

  const save = async (close = false) => {
    if (!canSave) return
    setBusy(true)
    setErr(null)
    const body = {
      ...r,
      slug: r.slug || undefined, // the server makes it from the title
      quiz_options: hasQuiz ? opts2.map((o) => o.trim()).filter(Boolean) : [],
      quiz_answer: hasQuiz ? r.quiz_answer : 0,
    }
    try {
      const saved = await api<Reel>(isNew ? '/cms/reels/' : `/cms/reels/${r.id}/`, { method: isNew ? 'POST' : 'PATCH', body })
      toast(isNew ? 'Reel created' : saved.is_published !== r.is_published ? (r.is_published ? 'Published. Learners can see it now.' : 'Unpublished. Only your team can see it.') : 'Reel saved')
      markClean(r)
      setSaved(structuredClone(r))
      setSavedAt(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))
      onSaved(saved ?? null, close)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const publish = usePublish(!!r.is_published, (v) => set({ is_published: v }), save)
  const discard = () => {
    setR(structuredClone(saved))
    setErr(null)
  }

  return (
    <Drawer
      live={isNew ? undefined : !!saved.is_published}
      dirty={dirty}
      onSave={canSave ? () => save(false) : undefined}
      readOnly={readOnly}
      title={isNew ? 'New reel' : r.title}
      onClose={onClose}
      error={err ?? (dirty ? blocker : null)}
      status={savedAt ? `Saved at ${savedAt}` : isNew ? 'Ctrl + S creates the reel' : null}
      footer={<SaveButtons isNew={isNew} busy={busy} canSave={canSave} onSave={save} onDiscard={discard} publish={{ live: !!saved.is_published, onChange: publish }} noun="reel" />}
      aside={<ReelPreview r={r} courseTitle={opts?.courses.find((c) => c.slug === r.course)?.title ?? r.course_title} />}
    >
      <FormCoach form="reel" uid={r.uid} draft={{ title: r.title, description: r.description, duration: r.duration, video_url: r.video_url }} />
      {!isNew && issues ? <NeedsAttention issues={issues} self={{ kind: 'reel', id: r.id }} /> : null}
      <FormSection title="Video" desc="Upload the clip or paste a link. Vertical 9:16 fills the phone screen.">
        <VideoField
          value={r.video_url ?? ''}
          onChange={(v) => set({ video_url: v })}
          onDuration={(d) => setR((x) => (x.duration === d ? x : { ...x, duration: d }))}
          disabled={readOnly}
        />
      </FormSection>

      <FormSection title="Details" desc="What learners see under the video.">
        <Field label="Title">
          <input className="input" value={r.title ?? ''} onChange={(e) => set({ title: e.target.value })} maxLength={80} placeholder="e.g. Pointers in 45 seconds" />
        </Field>
        <Field label="Description" hint="Shown when the caption is opened. Keep it to two or three lines.">
          <textarea className="textarea" value={r.description ?? ''} onChange={(e) => set({ description: e.target.value })} rows={3} />
        </Field>
        <div className="grid grid-2">
          <Field label="Course" hint="The reel links to this course">
            <select className="select" value={r.course ?? ''} onChange={(e) => set({ course: e.target.value })}>
              <option value="" disabled>
                Choose a course
              </option>
              {opts?.courses.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Topic" hint="A short tag on the reel">
            <input className="input" value={r.topic ?? ''} onChange={(e) => set({ topic: e.target.value })} placeholder="e.g. DSA" />
          </Field>
          <Field label="Length" hint={r.video_url ? 'Read from the video · m:ss' : 'm:ss · filled in from the video'}>
            <input className="input num" value={r.duration ?? ''} onChange={(e) => set({ duration: e.target.value })} pattern="\d{1,2}:\d{2}" placeholder="0:45" />
          </Field>
        </div>
      </FormSection>

      <FormSection
        title="Quick check"
        desc="Optional. One question shown after the reel; a right answer earns XP."
        action={
          hasQuiz && !readOnly ? (
            <button type="button" className="btn ghost sm" onClick={() => set({ quiz_question: '', quiz_options: ['', ''], quiz_answer: 0, quiz_why: '' })}>
              Remove
            </button>
          ) : null
        }
      >
        <Field label="Question">
          <input className="input" value={r.quiz_question ?? ''} onChange={(e) => set({ quiz_question: e.target.value })} placeholder="e.g. What does a pointer store?" />
        </Field>
        {hasQuiz ? (
          <>
            <div className="field">
              <span>Answers · tick the right one</span>
              <div className="stack" style={{ gap: 8 }} role="radiogroup" aria-label="Right answer">
                {opts2.map((o, i) => (
                  <div className="list-row" key={i}>
                    <input type="radio" name="answer" checked={r.quiz_answer === i} onChange={() => set({ quiz_answer: i })} aria-label={`Answer ${i + 1} is right`} />
                    <input className="input" value={o} placeholder={`Answer ${i + 1}`} onChange={(e) => set({ quiz_options: opts2.map((x, k) => (k === i ? e.target.value : x)) })} />
                    {opts2.length > 2 ? (
                      <RowTools
                        label="answer"
                        onDelete={() => {
                          const a = r.quiz_answer ?? 0
                          set({ quiz_options: opts2.filter((_, k) => k !== i), quiz_answer: i === a ? 0 : i < a ? a - 1 : a })
                        }}
                      />
                    ) : null}
                  </div>
                ))}
                {opts2.length < 4 ? (
                  <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => set({ quiz_options: [...opts2, ''] })}>
                    <Plus size={15} /> Add answer
                  </button>
                ) : null}
              </div>
            </div>
            <Field label="Why it's right" hint="Shown after they answer">
              <input className="input" value={r.quiz_why ?? ''} onChange={(e) => set({ quiz_why: e.target.value })} />
            </Field>
          </>
        ) : null}
      </FormSection>

      <MetadataPanel kind="reel" uid={isNew ? undefined : r.uid} readOnly={readOnly} />
      <ConnectionsPanel kind="reel" uid={isNew ? undefined : r.uid} readOnly={readOnly} />
    </Drawer>
  )
}
