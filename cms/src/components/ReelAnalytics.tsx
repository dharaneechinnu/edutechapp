import { BarChart3, Heart, MessageCircle, Share2, Table2 } from 'lucide-react'
import { useState } from 'react'
import type { ReelAnalytics as A } from '../api/client'
import { useData } from '../hooks/useData'
import { LineChart } from './LineChart'
import { Seg, Spinner } from './ui'

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
const secs = (ms: number) => (ms >= 60000 ? `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s` : `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)}s`)
const VERB = { like: 'liked', comment: 'commented on', share: 'shared' } as const
const ICON = { like: Heart, comment: MessageCircle, share: Share2 } as const

function when(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  if (mins < 1440) return `${Math.round(mins / 60)}h ago`
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/**
 * Reels overview: who watches, how far,
 * what they react to, and which reels lead. Shown as the Analytics tab of Reels.
 */
export function ReelAnalytics({ onOpen }: { onOpen: (slug: string) => void }) {
  const [days, setDays] = useState<'7' | '14' | '30'>('14')
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const { data, error } = useData<A>(`/cms/reels/analytics/?days=${days}`)

  if (error) return <div className="error-box">{error}</div>
  if (!data) return <Spinner />
  const { totals: t, period: p, series: s } = data

  const tiles = [
    { label: 'Views', value: p.views, sub: `${t.views.toLocaleString()} all time` },
    { label: 'Viewers', value: p.viewers, sub: 'people who watched' },
    { label: 'Average watch', value: p.views ? secs(p.avg_watch_ms) : '—', sub: 'per view' },
    { label: 'Watched to the end', value: p.completion === null ? '—' : `${p.completion}%`, sub: 'of views' },
  ]
  const series = [
    { key: 'views', label: 'Views', color: 'var(--series-3)', values: s.views },
    { key: 'likes', label: 'Likes', color: 'var(--series-1)', values: s.likes },
    { key: 'shares', label: 'Shares', color: 'var(--series-2)', values: s.shares },
  ]

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <p className="muted" style={{ margin: 0 }}>
          {t.live} live of {t.reels} reels · {t.likes.toLocaleString()} likes · {t.saves.toLocaleString()} saves · {t.comments.toLocaleString()} comments
        </p>
        <Seg
          value={days}
          onChange={setDays}
          label="Period"
          options={[
            { value: '7', label: '7 days' },
            { value: '14', label: '14 days' },
            { value: '30', label: '30 days' },
          ]}
        />
      </div>

      <div className="grid grid-4">
        {tiles.map(({ label, value, sub }) => (
          <div key={label} className="card stat">
            <div className="grow">
              <div className="stat-label">{label}</div>
              <div className="stat-value num">{typeof value === 'number' ? value.toLocaleString() : value}</div>
              <div className="small muted">{sub}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="split">
        <section className="card">
          <div className="card-head">
            <h2 className="grow">Trend</h2>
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
                  {x.label} <span className="muted num">{sum(x.values)}</span>
                </span>
              ))}
            </div>
            <LineChart days={data.days} series={series} table={view === 'table'} />
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2 className="grow">Top reels</h2>
          </div>
          <div className="card-pad stack" style={{ gap: 4 }}>
            {data.top.length === 0 ? <p className="muted small">No live reels yet.</p> : null}
            {data.top.map((r, i) => (
              <button key={r.id} type="button" className="rank-row" onClick={() => onOpen(r.slug)}>
                <span className="num muted rank-n">{i + 1}</span>
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="truncate" style={{ display: 'block', fontWeight: 600 }}>
                    {r.title}
                  </span>
                  <span className="small muted">
                    {r.views.toLocaleString()} views · {r.likes} likes{r.completion === null ? '' : ` · ${r.completion}% to the end`}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <h2 className="grow">Latest activity</h2>
        </div>
        {data.activity.length === 0 ? (
          <p className="card-pad muted small" style={{ margin: 0 }}>
            Likes, comments and shares will show here.
          </p>
        ) : (
          <ul className="feed">
            {data.activity.map((a, i) => {
              const Icon = ICON[a.kind]
              return (
                <li key={i}>
                  <span className="feed-icon">
                    <Icon size={15} />
                  </span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <b>{a.who}</b> {VERB[a.kind]} <b>{a.reel}</b>
                    {a.text ? <span className="feed-quote truncate">“{a.text}”</span> : null}
                  </span>
                  <span className="small muted">{when(a.at)}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
