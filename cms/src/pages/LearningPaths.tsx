import { ArrowDown, ArrowUp, Plus, Route, Trash2, UsersRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { Cohort, LearningPathRow, LinkEnd, PathStepRow } from '../api/client'
import { EndLine } from '../components/ConnectionsPanel'
import { PageTitle } from '../components/Layout'
import { Drawer, Empty, Field, FormSection, Seg, Spinner, Status, Switch } from '../components/ui'
import { useData } from '../hooks/useData'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'

/**
 * Learning paths: a route through items from any course (activities, reels, courses, other paths), assigned to a
 * cohort. Students see a published path once it is assigned to them and the `learning_paths` flag is on.
 */
export default function LearningPaths() {
  const canWrite = useCan('content', true)
  const { data, error, reload } = useData<LearningPathRow[]>('/cms/paths/')
  const [open, setOpen] = useState<number | null>(null)
  const toast = useToast()

  const create = async () => {
    try {
      const p = await api<LearningPathRow>('/cms/paths/', { method: 'POST', body: { title: 'New learning path' } })
      reload()
      setOpen(p.id)
    } catch (e) {
      toast((e as Error).message, 'err')
    }
  }

  if (open !== null) return <PathEditor id={open} readOnly={!canWrite} onClose={() => { setOpen(null); reload() }} />

  return (
    <>
      <div className="page-head">
        <PageTitle>Learning paths</PageTitle>
        {canWrite ? (
          <button className="btn" onClick={create}>
            <Plus size={17} /> New path
          </button>
        ) : null}
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : !data.length ? (
          <Empty icon={<Route size={30} />} title="No learning paths yet" action={canWrite ? <button className="btn sm" onClick={create}>Make the first one</button> : undefined} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Path</th>
                  <th style={{ textAlign: 'right' }}>Steps</th>
                  <th style={{ textAlign: 'right' }}>Assigned to</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id} tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => setOpen(p.id)} onKeyDown={(e) => e.key === 'Enter' && setOpen(p.id)}>
                    <td>
                      <strong>{p.title}</strong>
                      {p.description ? <div className="small muted">{p.description}</div> : null}
                    </td>
                    <td style={{ textAlign: 'right' }}>{p.steps_count ?? 0}</td>
                    <td style={{ textAlign: 'right' }}>{p.assigned_count ?? 0}</td>
                    <td><Status live={p.is_published} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

type Draft = Pick<LearningPathRow, 'title' | 'description' | 'completion' | 'completion_percent'> & { steps: PathStepRow[] }
const draftOf = (p: LearningPathRow): Draft => ({ title: p.title, description: p.description, completion: p.completion, completion_percent: p.completion_percent, steps: p.steps ?? [] })

function PathEditor({ id, readOnly, onClose }: { id: number; readOnly: boolean; onClose: () => void }) {
  const toast = useToast()
  const { data, error, setData } = useData<LearningPathRow>(`/cms/paths/${id}/`)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  if (error) return <div className="error-box">{error}</div>
  if (!data) return <Spinner />
  const d = draft ?? draftOf(data)
  const dirty = draft !== null
  const set = (patch: Partial<Draft>) => setDraft({ ...d, ...patch })
  const setStep = (i: number, patch: Partial<PathStepRow>) => set({ steps: d.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  const move = (i: number, by: number) => {
    // "Waits for" is a position: remember which item each step waits for, move, then find that item again.
    // A wait that would now point at itself or a step below is cleared.
    const waitsFor = d.steps.map((x) => (x.requires === null ? null : d.steps[x.requires]?.item.uid ?? null))
    const order = d.steps.map((_, j) => j)
    const [moved] = order.splice(i, 1)
    order.splice(i + by, 0, moved)
    const at = (uid: string | null) => (uid === null ? -1 : order.findIndex((j) => d.steps[j].item.uid === uid))
    set({ steps: order.map((j, pos) => { const w = at(waitsFor[j]); return { ...d.steps[j], requires: w >= 0 && w < pos ? w : null } }) })
  }
  const remove = (i: number) => set({ steps: d.steps.filter((_, j) => j !== i).map((x) => (x.requires === null ? x : x.requires === i ? { ...x, requires: null } : x.requires > i ? { ...x, requires: x.requires - 1 } : x)) })

  const send = async (body: Record<string, unknown>, done: string) => {
    setBusy(true)
    setProblem(null)
    try {
      const p = await api<LearningPathRow>(`/cms/paths/${id}/`, { method: 'PATCH', body })
      setData(p)
      setDraft(null)
      toast(done)
    } catch (e) {
      setProblem((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const save = () =>
    send(
      {
        title: d.title,
        description: d.description,
        completion: d.completion,
        completion_percent: d.completion_percent,
        steps: d.steps.map((s) => ({ item: `${s.item.kind}:${s.item.uid}`, required: s.required, requires: s.requires, min_score: s.min_score })),
      },
      'Path saved',
    )
  const publish = (v: boolean) => send({ is_published: v }, v ? 'Path published' : 'Path hidden from students')
  const remove_path = async () => {
    if (!window.confirm(`Delete “${data.title}”? Students lose it at once. Their progress in each item stays.`)) return
    await api(`/cms/paths/${id}/`, { method: 'DELETE' })
    toast('Path deleted')
    onClose()
  }

  return (
    <Drawer
      title={d.title || 'Learning path'}
      onClose={onClose}
      readOnly={readOnly}
      dirty={dirty}
      onSave={dirty && !busy ? save : undefined}
      live={data.is_published}
      ident={data.slug}
      error={problem}
      footer={
        readOnly ? undefined : (
          <>
            <div className="bar-left">
              <button type="button" className="btn ghost" onClick={remove_path} disabled={busy}><Trash2 size={15} /> Delete</button>
              {dirty ? <button type="button" className="btn ghost" onClick={() => setDraft(null)} disabled={busy}>Discard changes</button> : null}
            </div>
            <div className="bar-right">
              <button type="button" className="btn outline" onClick={() => publish(!data.is_published)} disabled={busy || dirty} title={dirty ? 'Save first' : undefined}>
                {data.is_published ? 'Unpublish' : 'Publish'}
              </button>
              <button type="button" className="btn" onClick={save} disabled={!dirty || busy}>{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </>
        )
      }
      aside={<Assignments path={data} readOnly={readOnly} onChange={(p) => setData(p)} />}
    >
      <fieldset disabled={readOnly} style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 16 }}>
        <Field label="Title">
          <input className="input" maxLength={80} value={d.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field label="Short description" hint="What students reach by the end, in one sentence.">
          <textarea className="textarea" rows={2} maxLength={300} value={d.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        <div className="field">
          <span>Finished when</span>
          <Seg value={d.completion} onChange={(v) => set({ completion: v })} label="Finished when" options={[{ value: 'all_required', label: 'Every required step is done' }, { value: 'percent', label: 'A share of the steps is done' }]} />
          {d.completion === 'percent' ? (
            <input className="input num" style={{ maxWidth: 120, marginTop: 8 }} inputMode="numeric" aria-label="Percent of steps" value={d.completion_percent} onChange={(e) => set({ completion_percent: Math.min(100, Math.max(1, Number(e.target.value) || 1)) })} />
          ) : null}
        </div>
        {data.problems?.length && !data.is_published ? (
          <div className="box small">
            <strong>Before publishing</strong>
            <ul style={{ margin: '4px 0 0 18px' }}>{data.problems.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        ) : null}
        <FormSection
          title={`Steps · ${d.steps.length}`}
          desc="Each step opens when the one before it is done (or the step you pick under “Waits for”). Optional steps never hold later ones back."
          action={readOnly ? null : <button type="button" className="btn sm" onClick={() => setAdding(true)}><Plus size={15} /> Add step</button>}
        >
          {adding ? <StepPicker taken={new Set(d.steps.map((s) => s.item.uid).concat(data.uid))} onPick={(item) => { set({ steps: [...d.steps, { item, required: true, requires: null, min_score: null }] }); setAdding(false) }} onCancel={() => setAdding(false)} /> : null}
          {!d.steps.length ? <span className="small muted">No steps yet. Add a reel, lesson, quiz, course or another path.</span> : null}
          <ol className="stack" style={{ gap: 8, paddingLeft: 0, listStyle: 'none', margin: 0 }}>
            {d.steps.map((s, i) => (
              <li key={`${s.item.kind}:${s.item.uid}`} className="box">
                <div className="row" style={{ gap: 8 }}>
                  <span className="pill">{i + 1}</span>
                  <div className="grow"><EndLine e={s.item} /></div>
                  {readOnly ? null : (
                    <span className="row" style={{ gap: 2 }}>
                      <button type="button" className="icon-btn" aria-label={`Move step ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={15} /></button>
                      <button type="button" className="icon-btn" aria-label={`Move step ${i + 1} down`} disabled={i === d.steps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></button>
                      <button type="button" className="icon-btn" aria-label={`Remove step ${i + 1}`} onClick={() => remove(i)}><Trash2 size={15} /></button>
                    </span>
                  )}
                </div>
                <div className="row" style={{ gap: 16, flexWrap: 'wrap', marginTop: 8 }}>
                  <span className="row" style={{ gap: 8 }}>
                    <Switch checked={s.required} onChange={(v) => setStep(i, { required: v })} label={`Step ${i + 1} required`} disabled={readOnly} />
                    <span className="small">{s.required ? 'Required' : 'Optional'}</span>
                  </span>
                  {i > 0 ? (
                    <label className="row small" style={{ gap: 6 }}>
                      Waits for
                      <select className="select" value={s.requires ?? ''} onChange={(e) => setStep(i, { requires: e.target.value === '' ? null : Number(e.target.value) })}>
                        <option value="">The step before</option>
                        {d.steps.slice(0, i).map((x, j) => <option key={j} value={j}>Step {j + 1}: {x.item.title}</option>)}
                      </select>
                    </label>
                  ) : null}
                  {s.item.kind === 'activity' && (s.item.type === 'quiz' || s.item.type === 'custom') ? (
                    <label className="row small" style={{ gap: 6 }}>
                      Pass mark %
                      <input className="input num" style={{ width: 70 }} inputMode="numeric" value={s.min_score ?? ''} placeholder="Any" onChange={(e) => setStep(i, { min_score: e.target.value === '' ? null : Math.min(100, Math.max(1, Number(e.target.value) || 1)) })} />
                    </label>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </FormSection>
      </fieldset>
    </Drawer>
  )
}

function StepPicker({ taken, onPick, onCancel }: { taken: Set<string>; onPick: (item: LinkEnd) => void; onCancel: () => void }) {
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250)
    return () => clearTimeout(t)
  }, [q])
  const results = useData<LinkEnd[]>(`/cms/search/?q=${encodeURIComponent(term)}`)
  const shown = (results.data ?? []).filter((r) => !taken.has(r.uid))
  return (
    <div className="box">
      <Field label="Add a step">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title" autoFocus />
      </Field>
      <div className="stack" style={{ gap: 2, maxHeight: 240, overflowY: 'auto' }} role="listbox" aria-label="Search results">
        {shown.map((r) => (
          <button key={`${r.kind}:${r.uid}`} type="button" role="option" aria-selected={false} className="btn ghost sm" style={{ justifyContent: 'flex-start', textAlign: 'left' }} onClick={() => onPick(r)}>
            <EndLine e={r} />
          </button>
        ))}
        {results.data && !shown.length ? <span className="small muted">Nothing matches “{term}”.</span> : null}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn ghost sm" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}

function Assignments({ path, readOnly, onChange }: { path: LearningPathRow; readOnly: boolean; onChange: (p: LearningPathRow) => void }) {
  const toast = useToast()
  const cohorts = useData<Cohort[]>('/cms/cohorts/')
  const [pick, setPick] = useState('')
  const taken = new Set((path.assignments ?? []).map((a) => a.cohort?.id))
  const refresh = async () => onChange(await api<LearningPathRow>(`/cms/paths/${path.id}/`))
  const assign = async () => {
    try {
      await api(`/cms/paths/${path.id}/assign/`, { method: 'POST', body: { cohort: Number(pick) } })
      setPick('')
      await refresh()
      toast('Assigned')
    } catch (e) {
      toast((e as Error).message, 'err')
    }
  }
  const unassign = async (aid: number, name: string) => {
    if (!window.confirm(`Take this path away from ${name}? Their progress in each item stays.`)) return
    await api(`/cms/paths/${path.id}/assign/${aid}/`, { method: 'DELETE' })
    await refresh()
  }
  return (
    <div className="card">
      <h3 className="section-title" style={{ marginTop: 0 }}><UsersRound size={16} aria-hidden /> Assigned to</h3>
      {!path.is_published ? <p className="small muted">Students see it once it is published.</p> : null}
      {(path.assignments ?? []).length ? (
        <div className="stack" style={{ gap: 4 }}>
          {(path.assignments ?? []).map((a) => {
            const name = a.cohort?.name ?? a.user?.name ?? 'Learner'
            return (
              <div key={a.id} className="list-row">
                <span className="grow">{name}{a.user ? <span className="small muted"> · one learner</span> : null}</span>
                {readOnly ? null : <button type="button" className="icon-btn" aria-label={`Unassign ${name}`} onClick={() => unassign(a.id, name)}><Trash2 size={15} /></button>}
              </div>
            )
          })}
        </div>
      ) : <span className="small muted">Nobody yet.</span>}
      {readOnly ? null : (
        <div className="row" style={{ gap: 6, marginTop: 10 }}>
          <select className="select grow" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Cohort">
            <option value="">Choose a cohort</option>
            {(cohorts.data ?? []).filter((c) => !taken.has(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button type="button" className="btn sm" disabled={!pick} onClick={assign}>Assign</button>
        </div>
      )}
    </div>
  )
}
