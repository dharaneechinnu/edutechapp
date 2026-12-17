import { CircleCheck, Lightbulb } from 'lucide-react'
import type { CoachForm, CoachGroup } from '../api/client'
import { useCoach } from '../hooks/useCoach'

const GROUPS: { group: CoachGroup; title: string }[] = [
  { group: 'must', title: 'To fix: learners would see something empty or broken' },
  { group: 'should', title: 'To improve' },
  { group: 'noise', title: 'Looks odd: check these' },
  { group: 'connect', title: 'Connect it' },
]
const SHOWN = 5

/**
 * Advice at the top of an editor, from the form as it is now (before Save). It never blocks a save.
 * Shows at most five lines, most important first; the rest are counted. Nothing shows while the flag is off.
 */
export function FormCoach({ form, draft, uid }: { form: CoachForm; draft: object; uid?: string | null }) {
  const result = useCoach(form, draft, uid)
  if (!result || !result.enabled) return null
  const all = GROUPS.flatMap((g) => result[g.group].map((f) => ({ ...f, title: g.title })))
  if (!all.length) {
    return (
      <div className="q-box ok" role="status">
        <CircleCheck size={16} aria-hidden /> Looks complete. Nothing missing, nothing odd.
      </div>
    )
  }
  const shown = all.slice(0, SHOWN)
  const hidden = all.length - shown.length
  return (
    <section className={`q-box ${result.must.length ? 'must' : 'should'}`} aria-label="Form check">
      <div className="q-head">
        <Lightbulb size={16} aria-hidden />
        <b>Before you save</b>
        <span className="small muted">{result.score} / 100</span>
      </div>
      {GROUPS.map(({ group, title }) => {
        const rows = shown.filter((f) => f.group === group)
        return rows.length ? (
          <div key={group}>
            <div className="q-group">{title}</div>
            <ul>
              {rows.map((f, i) => (
                <li key={`${f.check}-${i}`}>{f.message}</li>
              ))}
            </ul>
          </div>
        ) : null
      })}
      {hidden > 0 ? <span className="small muted">and {hidden} more</span> : null}
    </section>
  )
}
