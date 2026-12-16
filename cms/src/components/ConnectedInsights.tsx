import { Route, Sparkles, TrendingDown } from 'lucide-react'
import { useState } from 'react'
import type { Cohort, ConnectedInsights as Data, InsightLink } from '../api/client'
import { useData } from '../hooks/useData'
import { Empty, Field, Spinner } from './ui'

const SURFACE: Record<string, string> = { reel: 'After a reel', lesson: 'In a lesson', quiz_fail: 'After a missed quiz', quiz_pass: 'After a passed quiz', course_done: 'After a course' }
const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`)

function LinkRows({ rows }: { rows: InsightLink[] }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>From → suggested</th>
            <th style={{ textAlign: 'right' }}>Shown</th>
            <th style={{ textAlign: 'right' }}>Opened</th>
            <th style={{ textAlign: 'right' }}>Finished</th>
            <th style={{ textAlign: 'right' }}>Open rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id}>
              <td>
                <span className="small muted">{l.source.title ?? 'Deleted item'} →</span>
                <div><strong>{l.target.title ?? 'Deleted item'}</strong></div>
              </td>
              <td className="num" style={{ textAlign: 'right' }}>{l.shown}</td>
              <td className="num" style={{ textAlign: 'right' }}>{l.opened}</td>
              <td className="num" style={{ textAlign: 'right' }}>{l.completed}</td>
              <td className="num" style={{ textAlign: 'right' }}>{pct(l.ctr)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * Connected learning at a glance: are next-step suggestions used, do paths get finished, and which topics students
 * find hard. All counts are totals; nothing here names a student, and topics with fewer than 3 learners are hidden.
 */
export function ConnectedInsights({ days }: { days: string }) {
  const [cohort, setCohort] = useState('')
  const [type, setType] = useState('')
  const cohorts = useData<Cohort[]>('/cms/cohorts/')
  const q = new URLSearchParams({ days, ...(cohort ? { cohort } : {}), ...(type ? { type } : {}) })
  const { data, error } = useData<Data>(`/cms/insights/connected/?${q}`)

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
        <Field label="Cohort">
          <select className="select" value={cohort} onChange={(e) => setCohort(e.target.value)}>
            <option value="">All learners</option>
            {(cohorts.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Suggested after">
          <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Any item</option>
            <option value="activity">Activities</option>
            <option value="reel">Reels</option>
            <option value="course">Courses</option>
          </select>
        </Field>
      </div>
      {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : (
        <>
          {data.shown_all ? <p className="small muted">For this cohort: opens, finishes, paths and topics. Times shown are counted for everyone, so there is no open rate.</p> : null}
          <div className="grid grid-4">
            {[
              { label: 'Suggestions shown', value: data.totals.shown },
              { label: 'Opened', value: data.totals.opened, sub: `${pct(data.totals.ctr)} of shown` },
              { label: 'Finished after opening', value: data.totals.completed, sub: `${pct(data.totals.conversion)} of opened` },
              { label: 'Paths finished', value: data.paths.reduce((a, p) => a + p.completed, 0), sub: `of ${data.paths.reduce((a, p) => a + p.learners, 0)} assigned learners` },
            ].map((t) => (
              <div key={t.label} className="card stat">
                <span className="small muted">{t.label}</span>
                <strong className="num" style={{ fontSize: 26 }}>{t.value}</strong>
                {t.sub ? <span className="small muted">{t.sub}</span> : null}
              </div>
            ))}
          </div>
          <div className="grid grid-2" style={{ alignItems: 'start' }}>
            <div className="card">
              <h2 className="section-title" style={{ marginTop: 0 }}><Sparkles size={16} aria-hidden /> Most shown suggestions</h2>
              {data.links.length ? <LinkRows rows={data.links} /> : <Empty icon={<Sparkles size={26} />} title="No suggestions shown yet" />}
              {data.surfaces.length ? (
                <div className="stack small" style={{ gap: 4, marginTop: 12 }}>
                  {data.surfaces.map((s) => <div key={s.surface} className="row"><span className="grow">{SURFACE[s.surface] ?? s.surface}</span><span className="num">{s.opened} of {s.shown} opened</span></div>)}
                </div>
              ) : null}
            </div>
            <div className="card">
              <h2 className="section-title" style={{ marginTop: 0 }}><TrendingDown size={16} aria-hidden /> Topics students find hard</h2>
              <p className="small muted">Missed quiz questions by the topic set on each question. Topics with fewer than 3 learners are left out.</p>
              {data.topics.length ? (
                <div className="stack" style={{ gap: 6 }}>
                  {data.topics.map((t) => <div key={t.topic} className="row"><span className="grow">{t.topic}</span><span className="small muted num">{t.misses} misses · {t.learners} learners</span></div>)}
                </div>
              ) : <span className="small muted">Nothing yet. Give quiz questions a topic in the activity editor to see this.</span>}
            </div>
            <div className="card">
              <h2 className="section-title" style={{ marginTop: 0 }}><Route size={16} aria-hidden /> Learning paths</h2>
              {data.paths.length ? (
                <div className="stack" style={{ gap: 6 }}>
                  {data.paths.map((p) => (
                    <div key={p.id} className="row">
                      <span className="grow">{p.title}</span>
                      <span className="small muted num">{p.completed} finished · {p.started} started · {p.learners} assigned{p.sampled ? ' (counted for some learners only)' : ''}</span>
                    </div>
                  ))}
                </div>
              ) : <span className="small muted">No published path is assigned yet.</span>}
            </div>
            <div className="card">
              <h2 className="section-title" style={{ marginTop: 0 }}>Shown often, rarely opened</h2>
              <p className="small muted">Shown 20 times or more with fewer than 1 in 20 opened. Try a clearer note, or a different item.</p>
              {data.low.length ? <LinkRows rows={data.low} /> : <span className="small muted">None. Good.</span>}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
