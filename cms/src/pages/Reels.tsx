import { Bookmark, CheckCircle2, Film, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { api, type Options, type Reel } from '../api/client'
import { Confirm, Counts, Drawer, DrawerCancel, Empty, Field, RowTools, SearchBox, Seg, Spinner, Status, PublishPanel, StatusTiles, type Pager } from '../components/ui'
import { useDirty } from '../hooks/useDirty'
import { openRow, slugify, byStatus, type StatusFilter } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'
import { useUrlState } from '../hooks/useUrlState'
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
  is_published: true,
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
  const [tab, setTab] = useUrlState<'list' | 'analytics'>('view', 'list')
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return byStatus(data ?? [], status).filter((r) => !term || `${r.title} ${r.topic} ${r.course_title}`.toLowerCase().includes(term))
  }, [data, q, status])

  // Previous / next in the list as it is filtered and sorted now.
  const pagerFor = (e: Partial<Reel>): Pager | undefined => {
    const at = e.id ? rows.findIndex((x) => x.id === e.id) : -1
    return at < 0 ? undefined : { index: at, total: rows.length, onGo: (step) => setEditing(rows[at + step]) }
  }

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

      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : rows.length === 0 ? (
          <Empty icon={<Film size={30} />} title="No reels" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Reel</th>
                  <th className="hide-sm" style={{ textAlign: 'right' }} title="Watches of a second or more">Views</th>
                  <th className="hide-sm">Engagement</th>
                  <th className="hide-sm">Saves</th>
                  <th className="hide-sm" title="How many learners got the reel's quick check right">Quiz right</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} {...openRow(() => setEditing(r))}>
                    <td>
                      <div className="row">
                        {r.cover ? <img className="thumb tall" src={r.cover} alt="" /> : <div className="thumb tall"><Film size={18} /></div>}
                        <div className="grow">
                          <div style={{ fontWeight: 600 }}>{r.title}</div>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {editing ? (
        <ReelForm
          key={editing.id ?? 'new'}
          pager={pagerFor(editing)}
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

function ReelForm({ initial, opts, onClose, onSaved, readOnly, pager }: { pager?: Pager; initial: Partial<Reel>; opts: Options | null; onClose: () => void; onSaved: () => void; readOnly?: boolean }) {
  const toast = useToast()
  const [r, setR] = useState<Partial<Reel>>({ ...initial, quiz_options: initial.quiz_options?.length ? initial.quiz_options : ['', ''] })
  const dirty = useDirty(r)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const isNew = !initial.id
  const set = (patch: Partial<Reel>) => setR((x) => ({ ...x, ...patch }))
  const opts2 = r.quiz_options ?? []

  const save = async () => {
    setBusy(true)
    setErr(null)
    const hasQuiz = !!r.quiz_question?.trim()
    const body = {
      ...r,
      slug: r.slug || slugify(r.title ?? ''),
      quiz_options: hasQuiz ? opts2.map((o) => o.trim()).filter(Boolean) : [],
      quiz_answer: hasQuiz ? r.quiz_answer : 0,
    }
    try {
      await api(isNew ? '/cms/reels/' : `/cms/reels/${r.id}/`, { method: isNew ? 'POST' : 'PATCH', body })
      toast(isNew ? 'Reel added' : 'Reel saved')
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    await api(`/cms/reels/${r.id}/`, { method: 'DELETE' })
    toast('Reel deleted')
    onSaved()
  }

  const canSave = !(busy || !r.title?.trim() || !r.course)
  return (
    <Drawer
      pager={pager}
      aside={<PublishPanel live={!!r.is_published} onChange={(v) => set({ is_published: v })} meta={[{ label: 'ID', value: <span className="mono">{r.slug || 'Made from the title'}</span> }]} />}
      dirty={dirty}
      onSave={canSave ? save : undefined}
      readOnly={readOnly}
      title={isNew ? 'New reel' : r.title}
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
      {!isNew && r.stats ? (
        <div className="grid grid-3">
          {[
            ['Likes', r.stats.likes],
            ['Shares', r.stats.shares],
            ['Comments', r.stats.comments],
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

      <Field label="Title">
        <input className="input" value={r.title} onChange={(e) => set({ title: e.target.value, ...(isNew ? { slug: slugify(e.target.value) } : {}) })} maxLength={80} />
      </Field>
      <div className="grid grid-2">
        <Field label="Course" hint="Its cover is the reel thumbnail">
          <select className="select" value={r.course} onChange={(e) => set({ course: e.target.value })}>
            {opts?.courses.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Topic">
          <input className="input" value={r.topic} onChange={(e) => set({ topic: e.target.value })} placeholder="e.g. DSA" />
        </Field>
        <Field label="Length" hint="m:ss">
          <input className="input" value={r.duration} onChange={(e) => set({ duration: e.target.value })} pattern="\d{1,2}:\d{2}" />
        </Field>
        <Field label="ID" hint={r.id ? 'Fixed once created · the app links to it' : 'Leave empty to make one from the title'}>
          <input className="input mono" value={r.slug} readOnly={!!r.id} placeholder={slugify(r.title ?? '') || 'auto'} onChange={(e) => set({ slug: slugify(e.target.value) })} />
        </Field>
      </div>
      <Field label="Video link">
        <input className="input" value={r.video_url} onChange={(e) => set({ video_url: e.target.value })} placeholder="https://…" />
      </Field>
      <Field label="Description">
        <textarea className="textarea" value={r.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>

      <h3 className="section-title">Quick check (optional)</h3>
      <Field label="Question">
        <input className="input" value={r.quiz_question} onChange={(e) => set({ quiz_question: e.target.value })} />
      </Field>
      <div className="field">
        <span>Answers · pick the right one</span>
        <div className="stack" style={{ gap: 8 }} role="radiogroup">
          {opts2.map((o, i) => (
            <div className="list-row" key={i}>
              <input type="radio" name="answer" checked={r.quiz_answer === i} onChange={() => set({ quiz_answer: i })} aria-label={`Answer ${i + 1} is right`} />
              <input className="input" value={o} onChange={(e) => set({ quiz_options: opts2.map((x, k) => (k === i ? e.target.value : x)) })} />
              <RowTools
                label="answer"
                onDelete={() =>
                  set({ quiz_options: opts2.filter((_, k) => k !== i), quiz_answer: Math.max(0, (r.quiz_answer ?? 0) - (i <= (r.quiz_answer ?? 0) && r.quiz_answer ? 1 : 0)) })
                }
              />
            </div>
          ))}
          {opts2.length < 4 ? (
            <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => set({ quiz_options: [...opts2, ''] })}>
              <Plus size={15} /> Add answer
            </button>
          ) : null}
        </div>
      </div>
      <Field label="Why it's right">
        <input className="input" value={r.quiz_why} onChange={(e) => set({ quiz_why: e.target.value })} />
      </Field>

      {err ? <div className="error-box">{err}</div> : null}
      {confirm ? <Confirm title="Delete this reel?" text="Its likes, shares and comments go too." onYes={remove} onNo={() => setConfirm(false)} /> : null}
    </Drawer>
  )
}
