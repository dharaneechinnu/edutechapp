import { ArrowUpDown, BookOpen, FileText, ImagePlus, PlayCircle, Plus, Zap } from 'lucide-react'
import { Fragment, useState } from 'react'
import { api, type Course, type Language, type LessonRow, type ModuleRow, type Options, type Tr } from '../api/client'
import { Confirm, Counts, Drawer, DrawerCancel, Empty, Field, FormSection, RowTools, SaveButtons, Seg, Spinner, Status, StringList, PublishPanel, SearchBox, StatusTiles, type Pager } from '../components/ui'
import { useDirtyState } from '../hooks/useDirty'
import { byStatus, move, openRow, plural, slugify, type StatusFilter } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'
import { useUrlState } from '../hooks/useUrlState'
import { useData } from '../hooks/useData'
import { PageTitle } from '../components/Layout'
import { CourseReorder } from '../components/CourseReorder'

const LESSON_ICON = { video: PlayCircle, doc: FileText, activity: Zap } as const

const LEVELS = ['Beginner', 'Beginner to pro', 'Intermediate', 'Advanced']
const TYPE_ICON = { video: PlayCircle, doc: FileText, activity: Zap }
const EN = 'en'

/** Read / write one field of another language on a course, section or lesson. */
function trGet<T, K extends keyof T>(obj: { translations?: Tr<T> }, lang: string, key: K): T[K] | undefined {
  return obj.translations?.[lang]?.[key]
}
function trSet<O extends { translations?: Record<string, object> }>(obj: O, lang: string, key: string, value: string | string[]): O {
  const cur = obj.translations ?? {}
  return { ...obj, translations: { ...cur, [lang]: { ...(cur[lang] ?? {}), [key]: value } } }
}

/** Every piece of English text a course needs before it can be saved. */
function missingEnglish(c: Partial<Course>): string[] {
  const out: string[] = []
  if (!c.title?.trim()) out.push('Course title')
  if (!c.tag?.trim()) out.push('Track')
  ;(c.modules ?? []).forEach((m, mi) => {
    if (!m.title.trim()) out.push(`Section ${mi + 1} title`)
    m.lessons.forEach((l, li) => !l.title.trim() && out.push(`Section ${mi + 1}, lesson ${li + 1} title`))
  })
  return out
}

const blank: Partial<Course> = {
  slug: '',
  title: '',
  tag: '',
  level: 'Beginner',
  hours: '',
  cover: null,
  outcomes: [],
  ideas: [],
  code_file: '',
  code_lines: [],
  subject: '',
  class_year: '',
  board: '',
  is_published: false,
  order: 0,
  modules: [{ title: 'Section 1', lessons: [] }],
}

export default function Courses() {
  const canWrite = useCan('content', true)
  const { data, error, reload } = useData<Course[]>('/cms/courses/')
  const { data: opts, reload: reloadOpts } = useData<Options>('/cms/options/')
  const [editing, setEditing] = useState<Partial<Course> | null>(null)
  const [status, setStatus] = useUrlState<StatusFilter>('status', 'all')
  const [q, setQ] = useUrlState<string>('q', '')
  const [depth, setDepth] = useUrlState<'courses' | 'sections' | 'lessons'>('show', 'courses')
  const [reordering, setReordering] = useState(false)
  const term = q.trim().toLowerCase()
  const shown = byStatus(data ?? [], status).filter((c) => !term || `${c.title} ${c.tag} ${c.level} ${c.subject ?? ''} ${c.class_year ?? ''} ${c.board ?? ''}`.toLowerCase().includes(term))

  // Previous / next in the list as it is filtered and sorted now.
  const pagerFor = (e: Partial<Course>): Pager | undefined => {
    const at = e.id ? shown.findIndex((x) => x.id === e.id) : -1
    return at < 0 ? undefined : { index: at, total: shown.length, onGo: (step) => setEditing(shown[at + step]) }
  }

  return (
    <>
      <div className="page-head">
        <PageTitle>Courses</PageTitle>
        {canWrite ? (
          <div className="row" style={{ gap: 8 }}>
            {data && data.length > 1 ? (
              <button className="btn outline" onClick={() => setReordering(true)}>
                <ArrowUpDown size={16} /> Reorder
              </button>
            ) : null}
            <button className="btn" onClick={() => setEditing(blank)}>
              <Plus size={17} /> New course
            </button>
          </div>
        ) : null}
      </div>
      {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
        <div className="card">
          <Empty icon={<BookOpen size={30} />} title="No courses yet" />
        </div>
      ) : (
        <>
          <StatusTiles
            items={data}
            value={status}
            onChange={setStatus}
            extra={[
              { label: 'Learners', value: data.reduce((n, c) => n + c.stats.learners, 0), title: 'Learners enrolled, added up across courses' },
              { label: 'Lessons', value: data.reduce((n, c) => n + c.stats.lessons, 0) },
            ]}
          />
          <div className="list-toolbar">
            <SearchBox value={q} onChange={setQ} placeholder="Search courses" />
            <div className="grow" />
            <Seg
              value={depth}
              onChange={setDepth}
              label="Show"
              options={[
                { value: 'courses', label: 'Courses', title: 'Show the course list only' },
                { value: 'sections', label: 'Sections', title: 'Show the sections in each course' },
                { value: 'lessons', label: 'Lessons', title: 'Show every lesson in each section' },
              ]}
            />
          </div>
          <div className="card">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Course</th>
                    <th style={{ textAlign: 'right' }} className="hide-sm">Lessons</th>
                    <th style={{ textAlign: 'right' }} className="hide-sm">Learners</th>
                    <th className="hide-sm">Engagement</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((c) => (
                    <Fragment key={c.id}>
                    <tr {...openRow(() => setEditing(c))}>
                      <td>
                        <div className="cell-title">
                          {c.cover ? <img src={c.cover} alt="" /> : <span className="thumb"><BookOpen size={16} /></span>}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600 }} className="truncate">{c.title}</div>
                            <div className="small muted truncate">{c.tag} · {c.level}{c.hours ? ` · ${c.hours}` : ''}{c.subject ? ` · ${c.subject}` : ''}{c.class_year ? ` · ${c.class_year}` : ''}</div>
                          </div>
                        </div>
                      </td>
                      <td className="hide-sm num" style={{ textAlign: 'right' }}>{c.stats.lessons}</td>
                      <td className="hide-sm num" style={{ textAlign: 'right' }}>{c.stats.learners}</td>
                      <td className="hide-sm">
                        <div className="row" style={{ gap: 10 }}>
                          <Counts likes={c.stats.likes} shares={c.stats.shares} comments={c.stats.comments} />
                          <span className="small muted">{plural(c.stats.reels, 'reel')}</span>
                        </div>
                      </td>
                      <td><Status live={c.is_published} /></td>
                    </tr>
                    {depth !== 'courses'
                      ? c.modules.map((m, mi) => (
                          <Fragment key={m.id ?? `m${mi}`}>
                            <tr className="click tree-row" onClick={() => setEditing(c)}>
                              <td colSpan={5}>
                                <div className="tree-cell" style={{ paddingLeft: 24 }}>
                                  <span className="tree-n num">{mi + 1}</span>
                                  <b className="truncate">{m.title || 'Untitled section'}</b>
                                  <span className="small muted">{plural(m.lessons.length, 'lesson')}</span>
                                </div>
                              </td>
                            </tr>
                            {depth === 'lessons'
                              ? m.lessons.map((l, li) => {
                                  const Icon = LESSON_ICON[l.type]
                                  return (
                                    <tr key={l.id ?? `l${li}`} className="click tree-row lesson" onClick={() => setEditing(c)}>
                                      <td colSpan={5}>
                                        <div className="tree-cell" style={{ paddingLeft: 56 }}>
                                          <Icon size={15} className="muted" aria-hidden />
                                          <span className="truncate">{l.title || 'Untitled lesson'}</span>
                                          {l.meta ? <span className="small muted">{l.meta}</span> : null}
                                        </div>
                                      </td>
                                    </tr>
                                  )
                                })
                              : null}
                          </Fragment>
                        ))
                      : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
              {shown.length === 0 ? <div className="empty small">No courses match.</div> : null}
            </div>
          </div>
        </>
      )}
      {reordering && data ? (
        <CourseReorder
          courses={data}
          onClose={() => setReordering(false)}
          onSaved={() => {
            setReordering(false)
            reload()
          }}
        />
      ) : null}
      {editing && !editing.id ? (
        <CourseCreate
          opts={opts}
          tracks={[...new Set((data ?? []).map((x) => x.tag).filter(Boolean))]}
          onClose={() => setEditing(null)}
          onCreated={(saved) => {
            // Straight on to the full editor for lessons, cover and the rest.
            setEditing(saved)
            reload()
            reloadOpts()
          }}
        />
      ) : editing ? (
        <CourseForm
          key={editing.id ?? 'new'}
          pager={pagerFor(editing)}
          readOnly={!canWrite}
          initial={editing}
          opts={opts}
          onClose={() => setEditing(null)}
          onSaved={(saved, close) => {
            setEditing(close || !saved ? null : saved)
            reload()
            reloadOpts()
          }}
        />
      ) : null}
    </>
  )
}

/**
 * Step one of a new course: just what identifies it.
 * It's created as a draft, then the full editor opens for the cover, lessons and the rest.
 */
function CourseCreate({ opts, tracks, onClose, onCreated }: { opts: Options | null; tracks: string[]; onClose: () => void; onCreated: (c: Course) => void }) {
  const toast = useToast()
  const [c, setC] = useState({ title: '', tag: '', level: LEVELS[0], hours: '', slug: '' })
  const [slugEdited, setSlugEdited] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const slug = slugEdited ? c.slug : slugify(c.title)
  const taken = !!slug && (opts?.courses ?? []).some((x) => x.slug === slug)
  const dirty = !!(c.title || c.tag || c.hours)
  const blocker = !c.title.trim() ? 'Add a title to continue.' : !c.tag.trim() ? 'Add a track to continue.' : taken ? 'That ID is already used by another course.' : null

  const create = async () => {
    if (busy || blocker) return
    setBusy(true)
    setErr(null)
    try {
      const saved = await api<Course>('/cms/courses/', {
        method: 'POST',
        // Same fields the full editor sends; the cover is added there (it goes up as a file).
        body: { ...c, slug, outcomes: [], ideas: [], code_file: '', code_lines: [], order: 0, translations: {}, is_published: false, modules: [{ title: 'Section 1', lessons: [] }] },
      })
      toast('Course created as a draft')
      onCreated(saved)
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Drawer
      title="New course"
      onClose={onClose}
      dirty={dirty}
      onSave={blocker ? undefined : create}
      error={err ?? (dirty ? blocker : null)}
      status="Step 1 of 2 · then add the cover and lessons"
      footer={
        <>
          <DrawerCancel />
          <button className="btn" onClick={create} disabled={busy || !!blocker}>
            {busy ? 'Creating…' : 'Create and add lessons'}
          </button>
        </>
      }
    >
      <FormSection title="Start a course" desc="Only the basics now. It stays a draft, so learners don't see it until you turn it on.">
        <Field label="Title">
          <input className="input" value={c.title} maxLength={80} placeholder="e.g. C++ & DSA Foundations" onChange={(e) => setC({ ...c, title: e.target.value })} />
        </Field>
        <div className="grid grid-2">
          <Field label="Track" hint="Groups courses in the app, e.g. C++, Data Science">
            <input className="input" value={c.tag} list="course-tracks" onChange={(e) => setC({ ...c, tag: e.target.value })} />
            <datalist id="course-tracks">
              {tracks.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </Field>
          <Field label="Level">
            <select className="select" value={c.level} onChange={(e) => setC({ ...c, level: e.target.value })}>
              {LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </Field>
          <Field label="Total time" hint="Optional · e.g. 3h 20m">
            <input className="input" value={c.hours} onChange={(e) => setC({ ...c, hours: e.target.value })} />
          </Field>
          <Field label="ID" hint="Made from the title · the app links to it and it can't change later">
            <input
              className="input mono"
              value={slug}
              placeholder="auto"
              onChange={(e) => {
                setSlugEdited(true)
                setC({ ...c, slug: slugify(e.target.value) })
              }}
            />
          </Field>
        </div>
      </FormSection>
    </Drawer>
  )
}

function CourseForm({
  initial,
  opts,
  onClose,
  onSaved,
  readOnly,
  pager,
}: {
  pager?: Pager
  initial: Partial<Course>
  opts: Options | null
  onClose: () => void
  /** `close` false = "Save" (stay in the editor), true = "Save & close". */
  onSaved: (saved: Course | null, close: boolean) => void
  readOnly?: boolean
}) {
  const toast = useToast()
  const isNew = !initial.id
  const [c, setC] = useState<Partial<Course>>(() => structuredClone(initial))
  const [tab, setTab] = useState<'details' | 'lessons' | 'about'>('details')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(initial.cover ?? null)
  const [removeCover, setRemoveCover] = useState(false)
  const { dirty: changed, markClean } = useDirtyState(c)
  const dirty = changed || !!file || removeCover
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const { data: langs } = useData<Language[]>('/cms/languages/')
  const [lang, setLang] = useState(EN)
  const other = lang !== EN
  // Other languages staff can translate into; with none, the editor is plain English.
  const extraLangs = (langs ?? []).filter((l) => !l.default && l.is_active)
  const set = (patch: Partial<Course>) => setC((x) => ({ ...x, ...patch }))
  const missing = missingEnglish(c)
  const modules = c.modules ?? []
  const setModules = (m: ModuleRow[]) => set({ modules: m })
  const setLesson = (mi: number, li: number, patch: Partial<LessonRow>) =>
    setModules(modules.map((m, i) => (i !== mi ? m : { ...m, lessons: m.lessons.map((l, k) => (k === li ? { ...l, ...patch } : l)) })))

  const save = async (close = false) => {
    if (busy || missing.length) return
    setBusy(true)
    setErr(null)
    const fields = {
      slug: c.slug || slugify(c.title ?? ''),
      title: c.title,
      tag: c.tag,
      level: c.level,
      hours: c.hours,
      outcomes: (c.outcomes ?? []).filter((x) => x.trim()),
      ideas: (c.ideas ?? []).filter((x) => x.trim()),
      code_file: c.code_file,
      code_lines: c.code_lines ?? [],
      subject: (c.subject ?? '').trim(),
      class_year: (c.class_year ?? '').trim(),
      board: (c.board ?? '').trim(),
      is_published: c.is_published,
      order: c.order ?? 0,
      translations: c.translations ?? {},
      modules: modules.map((m) => ({
        ...m,
        lessons: m.lessons.map((l) => ({
          ...l,
          video: l.type === 'video' ? l.video || null : null,
          note: l.type === 'doc' ? l.note || null : null,
          exercise: l.type === 'activity' ? l.exercise || null : null,
        })),
      })),
    }
    let body: unknown = { ...fields, remove_cover: removeCover }
    if (file) {
      const fd = new FormData()
      Object.entries(fields).forEach(([k, v]) => fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')))
      fd.append('cover', file)
      body = fd
    }
    try {
      const saved = await api<Course>(isNew ? '/cms/courses/' : `/cms/courses/${c.id}/`, { method: isNew ? 'POST' : 'PATCH', body })
      toast(isNew ? 'Course added' : 'Course saved')
      markClean(c)
      setFile(null)
      setRemoveCover(false)
      setSavedAt(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))
      onSaved(saved ?? null, close)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    await api(`/cms/courses/${c.id}/`, { method: 'DELETE' })
    toast('Course deleted')
    onSaved(null, true)
  }

  const courseVideos = (opts?.videos ?? []).filter((v) => !c.slug || v.course__slug === c.slug)

  const canSave = !(busy || missing.length > 0)
  return (
    <Drawer
      pager={pager}
      aside={<PublishPanel live={!!c.is_published} onChange={(v) => set({ is_published: v })} meta={[{ label: 'ID', value: <span className="mono">{c.slug || 'Made from the title'}</span> }, { label: 'Lessons', value: modules.reduce((n, m) => n + m.lessons.length, 0) }, ...(c.stats ? [{ label: 'Learners', value: c.stats.learners }, { label: 'Reels', value: c.stats.reels }] : [])]} />}
      dirty={dirty}
      onSave={canSave ? () => save(false) : undefined}
      readOnly={readOnly}
      title={isNew ? 'New course' : c.title}
      onClose={onClose}
      error={err ?? (missing.length ? `Add ${extraLangs.length ? 'the English ' : ''}${missing[0].toLowerCase()}${missing.length > 1 ? ` (and ${missing.length - 1} more)` : ''} to save.` : null)}
      status={savedAt ? `Saved at ${savedAt}` : null}
      footer={<SaveButtons isNew={isNew} busy={busy} canSave={canSave} onSave={save} onDelete={() => setConfirm(true)} noun="course" />}
    >
      {extraLangs.length ? (
      <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <Seg
          value={lang}
          onChange={setLang}
          options={[
            { value: EN, label: 'English' },
            ...extraLangs.map((l) => ({ value: l.code, label: l.native_name })),
          ]}
        />
        <span className="small muted">{other ? 'Optional · empty fields show English' : 'Required'}</span>
      </div>
      ) : null}
      <Seg
        value={tab}
        onChange={setTab}
        options={[
          { value: 'details', label: 'Details' },
          { value: 'lessons', label: `Lessons · ${modules.reduce((n, m) => n + m.lessons.length, 0)}` },
          { value: 'about', label: 'About' },
        ]}
      />

      {tab === 'details' && (
        <>
          <div className="row" style={{ alignItems: 'stretch', gap: 14 }}>
            <label className="thumb" style={{ width: 180, height: 112, borderRadius: 14, cursor: 'pointer', overflow: 'hidden', position: 'relative' }} title="Upload cover">
              {preview ? <img src={preview} alt="Cover" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <ImagePlus size={26} />}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  setFile(f)
                  setRemoveCover(false)
                  setPreview(URL.createObjectURL(f))
                }}
              />
            </label>
            <div className="stack grow" style={{ gap: 8, justifyContent: 'center' }}>
              <div style={{ fontWeight: 600 }}>Cover image</div>
              <div className="small muted">Shown on course cards and as the reel thumbnail.</div>
              {preview ? (
                <button
                  type="button"
                  className="btn ghost sm"
                  style={{ alignSelf: 'flex-start', color: 'var(--danger)' }}
                  onClick={() => {
                    setPreview(null)
                    setFile(null)
                    setRemoveCover(true)
                  }}
                >
                  Remove
                </button>
              ) : null}
            </div>
          </div>
          <Field label={other || !extraLangs.length ? 'Title' : 'Title · English'}>
            {other ? (
              <input className="input" value={trGet(c, lang, 'title') ?? ''} placeholder={c.title} maxLength={120} onChange={(e) => setC((x) => trSet(x, lang, 'title', e.target.value))} />
            ) : (
              <input className="input" value={c.title} maxLength={80} onChange={(e) => set({ title: e.target.value, ...(isNew ? { slug: slugify(e.target.value) } : {}) })} />
            )}
          </Field>
          <div className="grid grid-2">
            <Field label="Track" hint="e.g. C++, Data Science">
              {other ? (
                <input className="input" value={trGet(c, lang, 'tag') ?? ''} placeholder={c.tag} onChange={(e) => setC((x) => trSet(x, lang, 'tag', e.target.value))} />
              ) : (
                <input className="input" value={c.tag} onChange={(e) => set({ tag: e.target.value })} />
              )}
            </Field>
            <Field label="Level">
              <select className="select" value={c.level} onChange={(e) => set({ level: e.target.value })}>
                {LEVELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </Field>
            <Field label="Total time" hint="e.g. 3h 20m">
              <input className="input" value={c.hours} onChange={(e) => set({ hours: e.target.value })} />
            </Field>
            <Field label="Subject" hint="e.g. Maths, Physics · empty for skill courses">
              <input className="input" value={c.subject ?? ''} maxLength={60} onChange={(e) => set({ subject: e.target.value })} />
            </Field>
            <Field label="Class / year" hint="e.g. Class 10, B.Com year 2">
              <input className="input" value={c.class_year ?? ''} maxLength={40} onChange={(e) => set({ class_year: e.target.value })} />
            </Field>
            <Field label="Board / university" hint="e.g. CBSE, State Board, Anna University">
              <input className="input" value={c.board ?? ''} maxLength={60} onChange={(e) => set({ board: e.target.value })} />
            </Field>
            <Field label="ID" hint={c.id ? 'Fixed once created · the app links to it' : 'Leave empty to make one from the title'}>
              <input className="input mono" value={c.slug} readOnly={!!c.id} placeholder={slugify(c.title ?? '') || 'auto'} onChange={(e) => set({ slug: slugify(e.target.value) })} />
            </Field>
          </div>
        </>
      )}

      {tab === 'lessons' && (
        <>
          {modules.map((m, mi) => (
            <div key={m.id ?? `new-${mi}`} className="box">
              <div className="box-head">
                <span className="pill blue">Section {mi + 1}</span>
                {other ? (
                  <input className="input grow" value={trGet(m, lang, 'title') ?? ''} placeholder={m.title} onChange={(e) => setModules(modules.map((x, i) => (i === mi ? trSet(x, lang, 'title', e.target.value) : x)))} aria-label="Section title" />
                ) : (
                  <input className="input grow" value={m.title} placeholder="Section title (English)" onChange={(e) => setModules(modules.map((x, i) => (i === mi ? { ...x, title: e.target.value } : x)))} aria-label="Section title" />
                )}
                <RowTools
                  label="module"
                  onUp={mi ? () => setModules(move(modules, mi, -1)) : undefined}
                  onDown={mi < modules.length - 1 ? () => setModules(move(modules, mi, 1)) : undefined}
                  onDelete={() => setModules(modules.filter((_, i) => i !== mi))}
                />
              </div>
              {m.lessons.map((l, li) => {
                const Icon = TYPE_ICON[l.type]
                return (
                  <div key={l.id ?? `n-${li}`} className="list-row" style={{ flexWrap: 'wrap' }}>
                    <Icon size={17} style={{ color: 'var(--muted)', flex: 'none' }} />
                    <select className="select" style={{ width: 112 }} value={l.type} onChange={(e) => setLesson(mi, li, { type: e.target.value as LessonRow['type'] })} aria-label="Type">
                      <option value="video">Video</option>
                      <option value="doc">Notes</option>
                      <option value="activity">Activity</option>
                    </select>
                    {other ? (
                      <>
                        <input className="input grow" style={{ minWidth: 160 }} value={trGet(l, lang, 'title') ?? ''} placeholder={l.title} onChange={(e) => setModules(modules.map((x, i) => (i !== mi ? x : { ...x, lessons: x.lessons.map((y, k) => (k === li ? trSet(y, lang, 'title', e.target.value) : y)) })))} aria-label="Lesson title" />
                        <input className="input" style={{ width: 96 }} value={trGet(l, lang, 'meta') ?? ''} placeholder={l.meta} onChange={(e) => setModules(modules.map((x, i) => (i !== mi ? x : { ...x, lessons: x.lessons.map((y, k) => (k === li ? trSet(y, lang, 'meta', e.target.value) : y)) })))} aria-label="Length" />
                      </>
                    ) : (
                      <>
                        <input className="input grow" style={{ minWidth: 160 }} value={l.title} placeholder="Lesson title (English)" onChange={(e) => setLesson(mi, li, { title: e.target.value })} aria-label="Lesson title" />
                        <input className="input" style={{ width: 96 }} value={l.meta} placeholder="6 min" onChange={(e) => setLesson(mi, li, { meta: e.target.value })} aria-label="Length" />
                      </>
                    )}
                    <select
                      className="select"
                      style={{ width: 170 }}
                      aria-label="Opens"
                      value={(l.type === 'video' ? l.video : l.type === 'doc' ? l.note : l.exercise) ?? ''}
                      onChange={(e) => setLesson(mi, li, l.type === 'video' ? { video: e.target.value } : l.type === 'doc' ? { note: e.target.value } : { exercise: e.target.value })}
                    >
                      <option value="">Opens…</option>
                      {(l.type === 'video' ? courseVideos : l.type === 'doc' ? opts?.notes ?? [] : opts?.exercises ?? []).map((o) => (
                        <option key={o.slug} value={o.slug}>
                          {o.title}
                        </option>
                      ))}
                    </select>
                    <RowTools
                      label="lesson"
                      onUp={li ? () => setModules(modules.map((x, i) => (i === mi ? { ...x, lessons: move(x.lessons, li, -1) } : x))) : undefined}
                      onDelete={() => setModules(modules.map((x, i) => (i === mi ? { ...x, lessons: x.lessons.filter((_, k) => k !== li) } : x)))}
                    />
                  </div>
                )
              })}
              {!other ? (
                <button
                  type="button"
                  className="btn ghost sm"
                  style={{ alignSelf: 'flex-start' }}
                  onClick={() => setModules(modules.map((x, i) => (i === mi ? { ...x, lessons: [...x.lessons, { title: '', type: 'video', meta: '' }] } : x)))}
                >
                  <Plus size={15} /> Add lesson
                </button>
              ) : null}
            </div>
          ))}
          {other ? (
            <div className="small muted">Add sections and lessons in English first, then translate them here.</div>
          ) : (
            <button type="button" className="btn outline" style={{ alignSelf: 'flex-start' }} onClick={() => setModules([...modules, { title: `Section ${modules.length + 1}`, lessons: [] }])}>
              <Plus size={16} /> Add section
            </button>
          )}
          {!isNew ? <div className="small muted">Learner progress is kept when you rename or reorder lessons.</div> : null}
        </>
      )}

      {tab === 'about' && (
        <>
          <Field label="What you'll learn" hint={other ? 'Leave empty to show the English list' : undefined}>
            {other ? (
              <StringList value={trGet(c, lang, 'outcomes') ?? []} onChange={(v) => setC((x) => trSet(x, lang, 'outcomes', v))} placeholder={c.outcomes?.[0] ?? 'One outcome'} />
            ) : (
              <StringList value={c.outcomes ?? []} onChange={(v) => set({ outcomes: v })} placeholder="One outcome" />
            )}
          </Field>
          <Field label="Key ideas" hint={other ? 'Leave empty to show the English list' : 'Shown under the video'}>
            {other ? (
              <StringList value={trGet(c, lang, 'ideas') ?? []} onChange={(v) => setC((x) => trSet(x, lang, 'ideas', v))} placeholder={c.ideas?.[0] ?? 'One idea'} />
            ) : (
              <StringList value={c.ideas ?? []} onChange={(v) => set({ ideas: v })} placeholder="One idea" />
            )}
          </Field>
          {other ? null : (
          <>
          <h3 className="section-title">Try the code</h3>
          <Field label="File name">
            <input className="input mono" value={c.code_file} placeholder="pointers.cpp" onChange={(e) => set({ code_file: e.target.value })} />
          </Field>
          <Field label="Code lines" hint="Put the output after // on the last line">
            <StringList mono value={c.code_lines ?? []} onChange={(v) => set({ code_lines: v })} addLabel="Add line" />
          </Field>
          </>
          )}
        </>
      )}

      {confirm ? <Confirm title="Delete this course?" text="Its lessons, videos and reels are deleted too." onYes={remove} onNo={() => setConfirm(false)} /> : null}
    </Drawer>
  )
}
