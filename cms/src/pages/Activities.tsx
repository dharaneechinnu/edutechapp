import { Plus, Zap } from 'lucide-react'
import { useState } from 'react'
import { api, type Exercise, type Options, type Question } from '../api'
import { Confirm, Drawer, DrawerCancel, Empty, Field, RowTools, Spinner, Status, StringList, Switch } from '../components/ui'
import { useDirty } from '../useDirty'
import { move, openRow, plural, slugify } from '../lib'
import { useToast } from '../toast'
import { useCan } from '../useSession'
import { useData } from '../useData'

const TYPE_PILL = { quiz: 'purple', code: 'orange', cards: 'blue' } as const
const newQuestion = (): Question => ({ kind: 'mcq', prompt: '', code: [], before: '', after: '', options: ['', ''], answer: 0, why: '' })
const blank: Partial<Exercise> = { slug: '', title: '', type: 'quiz', meta: '', xp: 20, course: null, is_published: false, order: 0, questions: [newQuestion()] }

export default function Activities() {
  const canWrite = useCan('content', true)
  const { data, error, reload } = useData<Exercise[]>('/cms/exercises/')
  const { data: opts } = useData<Options>('/cms/options/')
  const [editing, setEditing] = useState<Partial<Exercise> | null>(null)

  return (
    <>
      <div className="page-head">
        <h1>Activities</h1>
        {canWrite ? (
        <button className="btn" onClick={() => setEditing(blank)}>
          <Plus size={17} /> New activity
        </button>
        ) : null}
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty icon={<Zap size={30} />} title="No activities yet" />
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
                {data.map((e) => (
                  <tr key={e.id} {...openRow(() => setEditing(e))}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{e.title}</div>
                      <div className="small muted">
                        <span className="show-sm" style={{ textTransform: 'capitalize' }}>{e.type} · </span>
                        {plural(e.questions.length, 'question')} · +{e.xp} XP
                      </div>
                    </td>
                    <td className="hide-sm">
                      <span className={`pill ${TYPE_PILL[e.type]}`} style={{ textTransform: 'capitalize' }}>
                        {e.type}
                      </span>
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
      {editing ? (
        <ActivityForm
          readOnly={!canWrite}
          initial={editing}
          opts={opts}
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

function ActivityForm({ initial, opts, onClose, onSaved, readOnly }: { initial: Partial<Exercise>; opts: Options | null; onClose: () => void; onSaved: () => void; readOnly?: boolean }) {
  const toast = useToast()
  const isNew = !initial.id
  const [e, setE] = useState<Partial<Exercise>>(structuredClone(initial))
  const dirty = useDirty(e)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const set = (patch: Partial<Exercise>) => setE((x) => ({ ...x, ...patch }))
  const qs = e.questions ?? []
  const setQ = (i: number, patch: Partial<Question>) => set({ questions: qs.map((q, k) => (k === i ? { ...q, ...patch } : q)) })

  const save = async () => {
    setBusy(true)
    setErr(null)
    const body = {
      ...e,
      slug: e.slug || slugify(e.title ?? ''),
      questions: qs.map((q) => ({ ...q, options: q.kind === 'tf' ? ['True', 'False'] : q.options.map((o) => o.trim()).filter(Boolean) })),
    }
    try {
      await api(isNew ? '/cms/exercises/' : `/cms/exercises/${e.id}/`, { method: isNew ? 'POST' : 'PATCH', body })
      toast(isNew ? 'Activity added' : 'Activity saved')
      onSaved()
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    await api(`/cms/exercises/${e.id}/`, { method: 'DELETE' })
    toast('Activity deleted')
    onSaved()
  }

  const canSave = !(busy || !e.title?.trim() || !qs.length)
  return (
    <Drawer
      dirty={dirty}
      onSave={canSave ? save : undefined}
      readOnly={readOnly}
      wide
      title={isNew ? 'New activity' : e.title}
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
      {!isNew && e.stats ? (
        <div className="grid grid-3">
          {[
            ['Attempts', e.stats.attempts],
            ['Learners', e.stats.learners],
            ['Avg score', e.stats.avg_score === null ? '—' : `${e.stats.avg_score}%`],
          ].map(([k, v]) => (
            <div key={k} className="box" style={{ gap: 2 }}>
              <div className="stat-label">{k}</div>
              <div className="stat-value num" style={{ fontSize: 20 }}>
                {v}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 600 }}>Show in app</span>
        <Switch checked={!!e.is_published} onChange={(v) => set({ is_published: v })} label="Show in app" />
      </div>
      <Field label="Title">
        <input className="input" value={e.title} maxLength={80} onChange={(x) => set({ title: x.target.value, ...(isNew ? { slug: slugify(x.target.value) } : {}) })} />
      </Field>
      <div className="grid grid-3">
        <Field label="Type">
          <select className="select" value={e.type} onChange={(x) => set({ type: x.target.value as Exercise['type'] })}>
            <option value="quiz">Quiz</option>
            <option value="code">Code</option>
            <option value="cards">Cards</option>
          </select>
        </Field>
        <Field label="XP">
          <input className="input num" type="number" min={0} max={200} value={e.xp} onChange={(x) => set({ xp: Number(x.target.value) })} />
        </Field>
        <Field label="Label" hint="e.g. 4 Qs · 5 min">
          <input className="input" value={e.meta} onChange={(x) => set({ meta: x.target.value })} />
        </Field>
        <Field label="Course">
          <select className="select" value={e.course ?? ''} onChange={(x) => set({ course: x.target.value || null })}>
            <option value="">None</option>
            {opts?.courses.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="ID" hint={e.id ? 'Fixed once created · the app links to it' : 'Leave empty to make one from the title'}>
          <input className="input mono" value={e.slug} readOnly={!!e.id} placeholder={slugify(e.title ?? '') || 'auto'} onChange={(x) => set({ slug: slugify(x.target.value) })} />
        </Field>
      </div>

      <div className="section-title">Questions</div>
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
      <button type="button" className="btn outline" style={{ alignSelf: 'flex-start' }} onClick={() => set({ questions: [...qs, newQuestion()] })}>
        <Plus size={16} /> Add question
      </button>
      {err ? <div className="error-box">{err}</div> : null}
      {confirm ? <Confirm title="Delete this activity?" text="Learner results for it are removed too." onYes={remove} onNo={() => setConfirm(false)} /> : null}
    </Drawer>
  )
}
