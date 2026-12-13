import { Code2, Layers, ListChecks, MousePointerClick, Package, Plus, Zap, type LucideIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { api, type Exercise, type Options, type Question } from '../api/client'
import { uploadBundle, type PendingBundle } from '../api/bundleUpload'
import { BundleEditor } from '../components/BundleEditor'
import { CustomSection } from '../components/CustomSection'
import { Confirm, Drawer, DrawerCancel, Empty, Field, FormSection, RowTools, SaveButtons, Seg, Spinner, Status, StringList, PublishPanel, SearchBox, StatusTiles, type Pager } from '../components/ui'
import { useDirtyState } from '../hooks/useDirty'
import { move, openRow, plural, slugify, byStatus, type StatusFilter } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'
import { useUrlState } from '../hooks/useUrlState'
import { useData } from '../hooks/useData'
import { PageTitle } from '../components/Layout'
import Videos from './Videos'
import Notes from './Notes'

const TYPE_PILL = { quiz: 'purple', code: 'orange', cards: 'blue', web: 'live', custom: 'live' } as const
const TYPE_LABEL = { quiz: 'Quiz', code: 'Code', cards: 'Cards', web: 'Interactive', custom: 'Custom bundle' } as const
const newQuestion = (): Question => ({ kind: 'mcq', prompt: '', code: [], before: '', after: '', options: ['', ''], answer: 0, why: '' })
const blank: Partial<Exercise> = { slug: '', title: '', type: undefined, meta: '', xp: 20, course: null, is_published: false, order: 0, questions: [] }

/** The type cards a new activity starts from. */
const TYPES: { type: Exercise['type']; icon: LucideIcon; desc: string; example: string }[] = [
  { type: 'quiz', icon: ListChecks, desc: 'Multiple choice, fill the blank and true / false questions.', example: 'e.g. 5 questions on pointers' },
  { type: 'code', icon: Code2, desc: 'Questions built around code: read a snippet, fill in the missing line.', example: 'e.g. What does this loop print?' },
  { type: 'cards', icon: Layers, desc: 'Quick flash-card style checks, one idea per card.', example: 'e.g. Big-O of common operations' },
  { type: 'web', icon: MousePointerClick, desc: 'Your own HTML, CSS and JS running inside the app: games, simulations, drag and drop.', example: 'e.g. Sort the array by dragging' },
  { type: 'custom', icon: Package, desc: 'A game from the Bundles catalog with your own topic: same game, your questions and words, in every language.', example: 'e.g. Parts of a plant, as a match-the-pairs game' },
]
const files = (t?: Exercise['type']) => t === 'web' || t === 'custom'
const startOf = (type: Exercise['type']): Partial<Exercise> => ({
  ...blank,
  type,
  xp: files(type) ? 40 : 20,
  questions: files(type) ? [] : [newQuestion()],
  custom: type === 'custom' ? { bundle: null, text: {}, payload: {} } : undefined,
})

function TypePicker({ onPick, onClose }: { onPick: (t: Exercise['type']) => void; onClose: () => void }) {
  return (
    <Drawer title="New activity" onClose={onClose} footer={<DrawerCancel />} status="Choose a type to start">
      <FormSection title="What kind of activity?" desc="The type decides how learners answer it. Questions work for the first three; Interactive runs your own web page.">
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

function ActivityList() {
  const canWrite = useCan('content', true)
  const { data, error, reload } = useData<Exercise[]>('/cms/exercises/')
  const [status, setStatus] = useUrlState<StatusFilter>('status', 'all')
  const [q, setQ] = useUrlState<string>('q', '')
  const [course, setCourse] = useUrlState<string>('course', '')
  const [type, setType] = useUrlState<'' | Exercise['type']>('type', '')
  const { data: opts } = useData<Options>('/cms/options/')
  const [editing, setEditing] = useState<Partial<Exercise> | null>(null)
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return byStatus(data ?? [], status).filter(
      (e) =>
        (!term || `${e.title} ${e.meta} ${e.slug}`.toLowerCase().includes(term)) &&
        (!course || (course === '-' ? !e.course : e.course === course)) &&
        (!type || e.type === type),
    )
  }, [data, q, status, course, type])

  // Previous / next in the list as it is filtered and sorted now.
  const pagerFor = (e: Partial<Exercise>): Pager | undefined => {
    const at = e.id ? rows.findIndex((x) => x.id === e.id) : -1
    return at < 0 ? undefined : { index: at, total: rows.length, onGo: (step) => setEditing(rows[at + step]) }
  }

  return (
    <>
      <div className="page-head">
        <div />
        {canWrite ? (
        <button className="btn" onClick={() => setEditing(blank)}>
          <Plus size={17} /> New activity
        </button>
        ) : null}
      </div>
      {data && data.length ? (
        <>
          <StatusTiles
            items={data}
            value={status}
            onChange={setStatus}
            extra={[
              { label: 'Attempts', value: data.reduce((n, e) => n + e.stats.attempts, 0) },
              { label: 'Learners', value: data.reduce((n, e) => n + e.stats.learners, 0), title: 'Learners who tried an activity, added up across activities' },
            ]}
          />
          <div className="list-toolbar">
            <SearchBox value={q} onChange={setQ} placeholder="Search activities" />
            <select className="select" style={{ width: 210 }} value={course} onChange={(e) => setCourse(e.target.value)} aria-label="Course">
              <option value="">All courses</option>
              <option value="-">No course</option>
              {opts?.courses.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.title}
                </option>
              ))}
            </select>
            <select className="select" style={{ width: 160 }} value={type} onChange={(e) => setType(e.target.value as '' | Exercise['type'])} aria-label="Type">
              <option value="">All types</option>
              {(Object.keys(TYPE_LABEL) as Exercise['type'][]).map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
        </>
      ) : null}
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty icon={<Zap size={30} />} title="No activities yet" />
        ) : rows.length === 0 ? (
          <Empty icon={<Zap size={30} />} title="No activities match" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Activity</th>
                  <th className="hide-sm">Type</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Attempts</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Learners</th>
                  <th style={{ textAlign: 'right' }}>Avg score</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id} {...openRow(() => setEditing(e))}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{e.title}</div>
                      <div className="small muted">
                        <span className="show-sm">{TYPE_LABEL[e.type]} · </span>
                        {e.type === 'web'
                          ? e.bundle ? `v${e.bundle.version} · ${plural(e.bundle.files, 'file')}` : 'no files yet'
                          : e.type === 'custom'
                            ? e.custom?.bundle_info ? `${e.custom.bundle_info.name} v${e.custom.bundle_info.version}` : 'no bundle'
                            : plural(e.questions.length, 'question')}{' '}
                        · +{e.xp} XP
                      </div>
                    </td>
                    <td className="hide-sm">
                      <span className={`pill ${TYPE_PILL[e.type]}`}>{TYPE_LABEL[e.type]}</span>
                    </td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>
                      {e.stats.attempts}
                    </td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>
                      {e.stats.learners}
                    </td>
                    <td className="num" style={{ textAlign: 'right', fontWeight: 600 }}>
                      {e.stats.avg_score === null ? <span className="muted">—</span> : `${e.stats.avg_score}%`}
                    </td>
                    <td>
                      <Status live={e.is_published} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing && !editing.id && !editing.type ? (
        <TypePicker onPick={(t) => setEditing(startOf(t))} onClose={() => setEditing(null)} />
      ) : editing ? (
        <ActivityForm
          key={editing.id ?? 'new'}
          pager={pagerFor(editing)}
          readOnly={!canWrite}
          initial={editing}
          opts={opts}
          onClose={() => setEditing(null)}
          onChangeType={() => setEditing(blank)}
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
  readOnly,
  pager,
}: {
  pager?: Pager
  initial: Partial<Exercise>
  opts: Options | null
  onClose: () => void
  /** `close` false = "Save" (stay in the editor), true = "Save & close". */
  onSaved: (saved: Exercise | null, close: boolean) => void
  /** Back to the type cards (new activities only). */
  onChangeType: () => void
  readOnly?: boolean
}) {
  const toast = useToast()
  const [e, setE] = useState<Partial<Exercise>>(() => structuredClone(initial))
  const isNew = !e.id
  const [pending, setPending] = useState<PendingBundle | null>(null)
  const { dirty: changed, markClean } = useDirtyState(e)
  const dirty = changed || !!pending
  const web = e.type === 'web'
  const isCustom = e.type === 'custom'
  const noQuestions = web || isCustom
  // Set by the custom activity's payload box while its JSON doesn't parse.
  const [payloadErr, setPayloadErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const set = (patch: Partial<Exercise>) => setE((x) => ({ ...x, ...patch }))
  const qs = e.questions ?? []
  const setQ = (i: number, patch: Partial<Question>) => set({ questions: qs.map((q, k) => (k === i ? { ...q, ...patch } : q)) })
  const type = (e.type ?? 'quiz') as Exercise['type']
  const typeInfo = TYPES.find((t) => t.type === type)

  // What still stops a save, said in the action bar.
  const badQ = noQuestions ? -1 : qs.findIndex((q) => !q.prompt.trim() || (q.kind !== 'tf' && q.options.filter((o) => o.trim()).length < 2))
  const blocker = !e.title?.trim()
    ? 'Add a title to save.'
    : isCustom && !e.custom?.bundle
      ? 'Pick a bundle from the catalog.'
      : isCustom && payloadErr
        ? payloadErr
    : !noQuestions && !qs.length
      ? 'Add at least one question.'
      : badQ >= 0
        ? `Question ${badQ + 1} needs ${!qs[badQ].prompt.trim() ? 'its question text' : 'at least two answers'}.`
        : null
  const canSave = !busy && !blocker

  const save = async (close = false) => {
    if (!canSave) return
    setBusy(true)
    setErr(null)
    // The server won't make an Interactive activity live before it has files, and the files can only go up
    // once the activity is saved. So with new files and no saved ones yet, save it hidden first, upload,
    // then switch it live.
    const goLiveAfterUpload = web && !!pending && !e.bundle && !!e.is_published
    const body = {
      ...e,
      bundle: undefined,
      stats: undefined,
      ...(goLiveAfterUpload ? { is_published: false } : {}),
      custom: isCustom && e.custom ? { bundle: e.custom.bundle, text: e.custom.text, payload: e.custom.payload } : undefined,
      slug: e.slug || slugify(e.title ?? ''),
      questions: noQuestions ? [] : qs.map((q) => ({ ...q, options: q.kind === 'tf' ? ['True', 'False'] : q.options.map((o) => o.trim()).filter(Boolean) })),
    }
    try {
      let saved = await api<Exercise>(isNew ? '/cms/exercises/' : `/cms/exercises/${e.id}/`, { method: isNew ? 'POST' : 'PATCH', body })
      // Files go up after the activity exists. If they're refused, the activity stays open to fix them.
      if (web && pending) {
        setE((x) => ({ ...x, id: saved.id, slug: saved.slug, updated: saved.updated }))
        try {
          await uploadBundle(saved.id, pending)
          setPending(null)
        } catch (x) {
          setErr(`Activity saved as hidden, but the files weren't: ${(x as Error).message}`)
          return
        }
        if (goLiveAfterUpload) {
          saved = await api<Exercise>(`/cms/exercises/${saved.id}/`, { method: 'PATCH', body: { is_published: true, updated: saved.updated } })
        } else {
          saved = await api<Exercise>(`/cms/exercises/${saved.id}/`)
        }
      }
      // Keep the editor in step with what the server now holds (files, live state, edit time).
      const next = { ...e, id: saved.id, slug: saved.slug, bundle: saved.bundle, custom: saved.custom ?? e.custom, updated: saved.updated, is_published: saved.is_published }
      setE(next)
      toast(isNew ? 'Activity created' : 'Activity saved')
      markClean(next)
      setSavedAt(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))
      onSaved(saved, close)
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    await api(`/cms/exercises/${e.id}/`, { method: 'DELETE' })
    toast('Activity deleted')
    onSaved(null, true)
  }

  return (
    <Drawer
      pager={pager}
      aside={
        <>
          <PublishPanel
            live={!!e.is_published}
            onChange={(v) => set({ is_published: v })}
            meta={[
              { label: 'Type', value: <span className={`pill ${TYPE_PILL[type]}`}>{TYPE_LABEL[type]}</span> },
              { label: 'ID', value: <span className="mono">{e.slug || slugify(e.title ?? '') || 'Made from the title'}</span> },
              ...(noQuestions ? [] : [{ label: 'Questions', value: <span className="num">{qs.length}</span> }]),
            ]}
          />
          {!isNew && e.stats ? (
            <div className="card panel">
              <div className="panel-head">
                <h3>Results</h3>
              </div>
              <dl className="meta">
                <div>
                  <dt>Attempts</dt>
                  <dd className="num">{e.stats.attempts}</dd>
                </div>
                <div>
                  <dt>Learners</dt>
                  <dd className="num">{e.stats.learners}</dd>
                </div>
                <div>
                  <dt>Average score</dt>
                  <dd className="num">{e.stats.avg_score === null ? '—' : `${e.stats.avg_score}%`}</dd>
                </div>
              </dl>
            </div>
          ) : null}
        </>
      }
      dirty={dirty}
      onSave={canSave ? () => save(false) : undefined}
      readOnly={readOnly}
      title={isNew ? `New ${TYPE_LABEL[type].toLowerCase()} activity` : e.title}
      onClose={onClose}
      error={err ?? (dirty ? blocker : null)}
      status={savedAt ? `Saved at ${savedAt}` : null}
      footer={<SaveButtons isNew={isNew} busy={busy} canSave={canSave} onSave={save} onDelete={() => setConfirm(true)} noun="activity" />}
    >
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
          <input className="input" value={e.title ?? ''} maxLength={80} placeholder={typeInfo?.example} onChange={(x) => set({ title: x.target.value, ...(isNew ? { slug: slugify(x.target.value) } : {}) })} />
        </Field>
        <div className="grid grid-2">
          <Field label="Label" hint="The short line under the title in the app">
            <input className="input" value={e.meta ?? ''} placeholder={noQuestions ? 'e.g. 5 min' : `e.g. ${qs.length || 4} Qs · 5 min`} onChange={(x) => set({ meta: x.target.value })} />
          </Field>
          <Field label="XP" hint="Earned once, when it's finished">
            <input className="input num" type="number" min={0} max={200} value={e.xp ?? 0} onChange={(x) => set({ xp: Number(x.target.value) })} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Where it shows" desc="Linked to a course, it appears in that course's activities.">
        <div className="grid grid-2">
          <Field label="Course">
            <select className="select" value={e.course ?? ''} onChange={(x) => set({ course: x.target.value || null })}>
              <option value="">No course (Activities tab only)</option>
              {opts?.courses.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="ID" hint={e.id ? 'Fixed once created · the app links to it' : 'Made from the title; change it if you like'}>
            <input className="input mono" value={e.slug ?? ''} readOnly={!!e.id} placeholder={slugify(e.title ?? '') || 'auto'} onChange={(x) => set({ slug: slugify(x.target.value) })} />
          </Field>
        </div>
      </FormSection>

      {isCustom ? (
        <CustomSection value={e.custom ?? { bundle: null, text: {}, payload: {} }} onChange={(c) => set({ custom: c })} onPayloadError={setPayloadErr} readOnly={readOnly} title={e.title ?? ''} />
      ) : web ? (
        <FormSection title="Activity files" desc="Upload a .zip, a folder or the files.">
          {e.is_published && !e.bundle && !pending ? <div className="box warn small">Learners see it once its files are uploaded.</div> : null}
          <BundleEditor exerciseId={e.id} bundle={e.bundle} pending={pending} onPending={setPending} readOnly={readOnly} />
          <details className="more">
            <summary>How an activity talks to the app</summary>
            <div className="small" style={{ marginTop: 8, lineHeight: 1.6 }}>
              Every page gets a <span className="mono">Curiomate</span> object:
              <ul className="file-list">
                <li><span className="mono">Curiomate.complete({'{'} score: 3, total: 4 {'}'})</span> when the learner finishes. The app shows the result and gives the XP above, once.</li>
                <li><span className="mono">Curiomate.progress(0.5)</span> fills the app's progress bar.</li>
                <li><span className="mono">Curiomate.close()</span> leaves without finishing.</li>
                <li><span className="mono">Curiomate.user.name</span>, <span className="mono">Curiomate.user.language</span> and <span className="mono">Curiomate.theme</span> (light or dark).</li>
              </ul>
              It runs in a locked sandbox: no logins, cookies or storage from the app, and no pop-up windows. Pictures, fonts and scripts from https:// websites still load.
            </div>
          </details>
        </FormSection>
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
                Code snippet {q.code.length ? `· ${q.code.length} lines` : '(optional)'}
              </summary>
              <div style={{ marginTop: 8 }}>
                <StringList mono value={q.code} onChange={(v) => setQ(i, { code: v })} addLabel="Add line" />
              </div>
            </details>
          ) : null}
          {q.kind === 'fill' ? (
            <div className="row">
              <input className="input mono" value={q.before} placeholder="Code before blank" onChange={(x) => setQ(i, { before: x.target.value })} aria-label="Before" />
              <span className="pill draft">___</span>
              <input className="input mono" value={q.after} placeholder="Code after blank" onChange={(x) => setQ(i, { after: x.target.value })} aria-label="After" />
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
                    <input className={`input ${q.kind === 'fill' ? 'mono' : ''}`} value={o} placeholder={`Answer ${k + 1}`} onChange={(x) => setQ(i, { options: q.options.map((y, j) => (j === k ? x.target.value : y)) })} />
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
        </div>
      ))}
        <button type="button" className="btn outline" style={{ justifySelf: 'start' }} onClick={() => set({ questions: [...qs, newQuestion()] })}>
          <Plus size={16} /> Add question
        </button>
      </FormSection>
      )}
      {confirm ? <Confirm title="Delete this activity?" text="Learner results for it are removed too." onYes={remove} onNo={() => setConfirm(false)} /> : null}
    </Drawer>
  )
}

/**
 * Everything a lesson can open, in one place: videos, activities (quizzes, games, bundles) and notes.
 * Each item is made once here and can then be used in any section.
 */
export default function Activities() {
  const [kind, setKind] = useUrlState<'activities' | 'videos' | 'notes'>('kind', 'activities')
  return (
    <>
      <PageTitle desc="Videos, activities and notes. Make each one here, then use it in any section of any course.">Activities</PageTitle>
      <div className="list-toolbar">
        <Seg
          value={kind}
          onChange={setKind}
          label="Kind"
          options={[
            { value: 'activities', label: 'Activities', title: 'Quizzes, code exercises, flashcards, games and bundles' },
            { value: 'videos', label: 'Videos' },
            { value: 'notes', label: 'Notes' },
          ]}
        />
      </div>
      {kind === 'videos' ? <Videos embedded /> : kind === 'notes' ? <Notes embedded /> : <ActivityList />}
    </>
  )
}
