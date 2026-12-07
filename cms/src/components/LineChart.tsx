import { useEffect, useRef, useState } from 'react'

export type Series = { key: string; label: string; color: string; values: number[] }

const H = 220
const PAD = { top: 12, right: 78, bottom: 26, left: 34 }

function niceMax(v: number) {
  if (v <= 4) return 4
  const pow = 10 ** Math.floor(Math.log10(v))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s * 4 >= v) ?? pow * 10
  return step * 4
}

const dayLabel = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

/** Multi-series line chart: one y-axis, crosshair tooltip, legend + direct end labels, optional table view. */
export function LineChart({ days, series, table }: { days: string[]; series: Series[]; table: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(640)
  const [hover, setHover] = useState<number | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  if (table) {
    return (
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Day</th>
              {series.map((s) => (
                <th key={s.key} style={{ textAlign: 'right' }}>
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((d, i) => (
              <tr key={d}>
                <td>{dayLabel(d)}</td>
                {series.map((s) => (
                  <td key={s.key} className="num" style={{ textAlign: 'right' }}>
                    {s.values[i]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)))
  const iw = w - PAD.left - PAD.right
  const ih = H - PAD.top - PAD.bottom
  const x = (i: number) => PAD.left + (days.length < 2 ? iw / 2 : (i * iw) / (days.length - 1))
  const y = (v: number) => PAD.top + ih - (v / max) * ih
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * max))
  const labelEvery = Math.ceil(days.length / Math.max(2, Math.floor(iw / 64)))

  // Direct labels at the line ends, nudged apart so they never overlap.
  const ends = series
    .map((s) => ({ s, y: y(s.values[s.values.length - 1] ?? 0) }))
    .sort((a, b) => a.y - b.y)
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14
  // If pushing labels down ran them past the bottom axis, slide the whole stack back up.
  const overflow = ends.length ? ends[ends.length - 1].y - (PAD.top + ih - 4) : 0
  if (overflow > 0) ends.forEach((e) => (e.y -= overflow))

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - box.left
    const i = Math.round(((px - 0) / box.width) * (days.length - 1))
    setHover(Math.max(0, Math.min(days.length - 1, i)))
  }

  return (
    <div className="chart" ref={ref}>
      <svg height={H} role="img" aria-label={`Daily ${series.map((s) => s.label.toLowerCase()).join(', ')} for the last ${days.length} days`}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="gridline" x1={PAD.left} x2={PAD.left + iw} y1={y(t)} y2={y(t)} />
            <text className="axis" x={PAD.left - 8} y={y(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {days.map((d, i) =>
          (i % labelEvery === 0 && days.length - 1 - i >= labelEvery) || i === days.length - 1 ? (
            <text key={d} className="axis" x={x(i)} y={H - 6} textAnchor={i === days.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'}>
              {dayLabel(d)}
            </text>
          ) : null,
        )}
        {hover !== null ? <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + ih} stroke="var(--line)" strokeWidth={1} /> : null}
        {series.map((s) => (
          <polyline
            key={s.key}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
          />
        ))}
        {hover !== null
          ? series.map((s) => <circle key={s.key} cx={x(hover)} cy={y(s.values[hover])} r={4.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />)
          : null}
        {ends.map(({ s, y: ly }) => (
          <text key={s.key} className="end-label" x={PAD.left + iw + 8} y={ly + 4} fill={s.color}>
            {s.label}
          </text>
        ))}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={iw}
          height={ih}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
      {hover !== null ? (
        <div className="tip" style={{ left: Math.min(x(hover) + 12, w - 150), top: 8 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>{dayLabel(days[hover])}</div>
          {series.map((s) => (
            <div key={s.key} className="row" style={{ gap: 6, justifyContent: 'space-between' }}>
              <span>
                <span className="swatch" style={{ background: s.color }} />
                {s.label}
              </span>
              <b className="num">{s.values[hover]}</b>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
