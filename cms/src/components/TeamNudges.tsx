import { Link } from 'react-router-dom'
import type { NudgesResult } from '../api/client'
import { useData } from '../hooks/useData'

/**
 * "Worth doing next": suggestions for the content team that the counts above don't say (drafts that have waited,
 * languages with missing titles, activities in no section). Nothing shows while the `form_coach` flag is off, or when
 * there is nothing to suggest.
 */
export function TeamNudges() {
  const { data } = useData<NudgesResult>('/cms/nudges/')
  if (!data || !data.enabled || !data.nudges.length) return null
  return (
    <section className="card" aria-labelledby="nudges-h">
      <div className="card-head">
        <h2 className="grow" id="nudges-h">Worth doing next</h2>
      </div>
      <div className="todo">
        {data.nudges.map((n) => (
          <Link key={n.key} to={n.to}>
            <span className="num">{n.count}</span>
            <span>{n.message}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
