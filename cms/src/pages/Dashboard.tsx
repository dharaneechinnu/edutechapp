import { BarChart3, BookOpen, Film, MessageCircle, Share2, Table2, ThumbsUp, Users, Zap } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Dashboard as D } from '../api/client'
import { ConnectedInsights } from '../components/ConnectedInsights'
import { LineChart } from '../components/LineChart'
import { TeamNudges } from '../components/TeamNudges'
import { Counts, Seg, Spinner } from '../components/ui'
import { useAttention } from '../hooks/useAttention'
import { useData } from '../hooks/useData'
import { useUrlState } from '../hooks/useUrlState'
import { useSession } from '../session/useSession'
import { PageTitle } from '../components/Layout'

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

export default function Dashboard() {
  const [days, setDays] = useState<'7' | '14' | '30'>('14')
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const [tab, setTab] = useUrlState<'overview' | 'connected'>('tab', 'overview')
  const { data, error } = useData<D>(`/cms/stats/?days=${days}`)
  const { me, can } = useSession()
  const attention = useAttention(can, me.role)
  const todo = attention?.filter((a) => a.count > 0) ?? []

  const tabs = <Seg value={tab} onChange={setTab} label="Dashboard view" options={[{ value: 'overview', label: 'Overview' }, { value: 'connected', label: 'Connected learning' }]} />
  const range = <Seg value={days} onChange={setDays} options={[{ value: '7', label: '7 days' }, { value: '14', label: '14 days' }, { value: '30', label: '30 days' }]} />
  if (tab === 'connected') {
    return (
      <div className="stack" style={{ gap: 16 }}>
        <div className="page-head">
          <PageTitle>Dashboard</PageTitle>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{tabs}{range}</div>
        </div>
        <ConnectedInsights days={days} />
      </div>
    )
  }
  if (error) return <div className="error-box">{error}</div>
  if (!data) return <Spinner />
  const t = data.totals
  const s = data.series

  const tiles = [
    { label: 'Learners', value: t.learners, sub: `${t.active_today} active today`, icon: Users },
    { label: 'Likes', value: t.likes, sub: `+${sum(s.likes)} in ${days} days`, icon: ThumbsUp },
    { label: 'Shares', value: t.shares, sub: `+${sum(s.shares)} in ${days} days`, icon: Share2 },
    { label: 'Comments', value: t.comments, sub: `+${sum(s.comments)} in ${days} days`, icon: MessageCircle },
  ]
  const content = [
    { label: 'Courses', value: t.courses, icon: BookOpen, to: '/courses' },
    { label: 'Reels', value: t.reels, icon: Film, to: '/reels' },
    { label: 'Activities', value: t.activities, icon: Zap, to: '/activities' },
    { label: 'Practice attempts', value: t.attempts, icon: BarChart3, to: '/activities' },
  ]
  const series = [
    { key: 'likes', label: 'Likes', color: 'var(--series-1)', values: s.likes },
    { key: 'shares', label: 'Shares', color: 'var(--series-2)', values: s.shares },
    { key: 'comments', label: 'Comments', color: 'var(--series-3)', values: s.comments },
  ]

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head">
        <PageTitle>Dashboard</PageTitle>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{tabs}{range}</div>
      </div>

      {attention?.length ? (
        <section className="card" aria-labelledby="todo-h">
          <div className="card-head">
            <h2 className="grow" id="todo-h">Needs your attention</h2>
          </div>
          {todo.length ? (
            <div className="todo">
              {todo.map((a) => (
                <Link key={a.label} to={a.to}>
                  <span className="num">{a.count}</span>
                  <span>
                    <b>{a.label}</b>
                    <span className="todo-hint">{a.hint}</span>
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="todo-clear">You're all caught up: nothing to review and no drafts waiting.</div>
          )}
        </section>
      ) : null}

      <TeamNudges />

      <div className="grid grid-4">
        {tiles.map(({ label, value, sub, icon: Icon }) => (
          <div key={label} className="card stat">
            <div className="stat-icon" style={{ background: 'var(--surface-2)', color: 'var(--text-2)' }}>
              <Icon size={20} />
            </div>
            <div className="grow">
              <div className="stat-label">{label}</div>
              <div className="stat-value num">{value.toLocaleString()}</div>
              <div className="small muted">{sub}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="split">
        <section className="card">
          <div className="card-head">
            <h2 className="grow">Engagement</h2>
            <Seg
              value={view}
              onChange={setView}
              options={[
                { value: 'chart', label: <BarChart3 size={15} aria-label="Chart" /> },
                { value: 'table', label: <Table2 size={15} aria-label="Table" /> },
              ]}
            />
          </div>
          <div className="card-pad stack" style={{ gap: 10 }}>
            <div className="legend">
              {series.map((x) => (
                <span key={x.key}>
                  <span className="swatch" style={{ background: x.color }} />
                  {x.label}
                </span>
              ))}
            </div>
            <LineChart days={data.days} series={series} table={view === 'table'} />
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2 className="grow">Top reels</h2>
            <Link to="/reels" className="small" style={{ fontWeight: 600 }}>
              All reels
            </Link>
          </div>
          <div className="card-pad stack" style={{ gap: 12 }}>
            {data.top_reels.map((r, i) => (
              <div key={r.id} className="row">
                <span className="num muted" style={{ width: 16, fontWeight: 700 }}>
                  {i + 1}
                </span>
                <div className="grow">
                  <div className="truncate" style={{ fontWeight: 600 }}>
                    {r.title}
                  </div>
                  <Counts likes={r.likes} shares={r.shares} comments={r.comments} />
                </div>
              </div>
            ))}
            {!data.top_reels.length ? <div className="muted">No reels yet</div> : null}
          </div>
        </section>
      </div>

      <div className="grid grid-4">
        {content.map(({ label, value, icon: Icon, to }) => (
          <Link key={label} to={to} className="card stat" style={{ color: 'inherit' }}>
            <div className="stat-icon" style={{ background: 'var(--surface-2)', color: 'var(--text-2)' }}>
              <Icon size={19} />
            </div>
            <div>
              <div className="stat-label">{label}</div>
              <div className="stat-value num" style={{ fontSize: 20 }}>
                {value}
              </div>
            </div>
          </Link>
        ))}
      </div>

      <div className="grid grid-2">
        <section className="card">
          <div className="card-head">
            <h2 className="grow">Popular courses</h2>
            <span className="small muted">learners</span>
          </div>
          <div className="card-pad stack" style={{ gap: 10 }}>
            {data.top_courses.map((c) => {
              const max = Math.max(1, ...data.top_courses.map((x) => x.learners))
              return (
                <div key={c.id} className="stack" style={{ gap: 5 }}>
                  <div className="row">
                    <span className="grow truncate" style={{ fontWeight: 600 }}>
                      {c.title}
                    </span>
                    <span className="num" style={{ fontWeight: 700 }}>
                      {c.learners}
                    </span>
                  </div>
                  <div style={{ height: 8, borderRadius: 4, background: 'var(--surface-2)' }}>
                    <div style={{ height: 8, borderRadius: 4, width: `${(c.learners / max) * 100}%`, background: 'var(--primary-text)', minWidth: c.learners ? 8 : 0 }} />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
        <section className="card">
          <div className="card-head">
            <h2 className="grow">New comments</h2>
            <Link to="/comments" className="small" style={{ fontWeight: 600 }}>
              Moderate
            </Link>
          </div>
          <div className="card-pad stack" style={{ gap: 12 }}>
            {data.recent_comments.map((c) => (
              <div key={c.id}>
                <div style={{ fontWeight: 600 }}>“{c.text}”</div>
                <div className="small muted truncate">
                  {c.user_name} · {c.reel_title}
                </div>
              </div>
            ))}
            {!data.recent_comments.length ? <div className="muted">No comments yet</div> : null}
          </div>
        </section>
      </div>
    </div>
  )
}
