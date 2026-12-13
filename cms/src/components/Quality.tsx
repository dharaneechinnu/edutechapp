import { AlertTriangle, CircleAlert, CircleCheck, Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { QualityIssue, QualityKind } from '../api/client'
import { fixLink } from '../hooks/useQuality'

const KIND_NAME: Record<QualityKind, string> = { course: 'Course', section: 'Section', activity: 'Activity', reel: 'Reel' }

/** A small mark in a list row: red when learners see something broken, amber for polish. Nothing when all is well. */
export function QualityChip({ issues }: { issues: QualityIssue[] }) {
  if (!issues.length) return null
  const must = issues.filter((i) => i.severity === 'must').length
  const label = must ? `${must} to fix` : `${issues.length} to improve`
  return (
    <span className={`q-chip ${must ? 'must' : 'should'}`} title={issues.map((i) => `• ${i.message}`).join('\n')}>
      {must ? <CircleAlert size={13} aria-hidden /> : <Info size={13} aria-hidden />}
      {label}
    </span>
  )
}

/**
 * "Needs attention" at the top of an editor: what this item (and, for a course, its sections and activities)
 * still needs. Problems with another item link to its editor. Shows a quiet "ready" line when there is nothing.
 */
export function NeedsAttention({ issues, self, loading }: { issues: QualityIssue[]; self?: { kind: QualityKind; id?: number }; loading?: boolean }) {
  if (loading) return null
  if (!issues.length) {
    return (
      <div className="q-box ok" role="status">
        <CircleCheck size={16} aria-hidden /> Nothing missing. Learners get the full experience.
      </div>
    )
  }
  const must = issues.filter((i) => i.severity === 'must')
  const should = issues.filter((i) => i.severity === 'should')
  const row = (i: QualityIssue, k: number) => {
    const own = self && i.kind === self.kind && i.id === self.id
    return (
      <li key={`${i.kind}-${i.id}-${i.check}-${k}`}>
        {own ? null : (
          <>
            <Link to={fixLink(i)} className="q-where">
              {KIND_NAME[i.kind]}: {i.title || 'Untitled'}
            </Link>
            {!i.is_published ? <span className="pill draft">Draft</span> : null}{' '}
          </>
        )}
        <span>{i.message}</span>
      </li>
    )
  }
  return (
    <section className={`q-box ${must.length ? 'must' : 'should'}`} aria-label="Needs attention">
      <div className="q-head">
        <AlertTriangle size={16} aria-hidden />
        <b>Needs attention</b>
        <span className="small muted">
          {must.length ? `${must.length} to fix` : ''}
          {must.length && should.length ? ' · ' : ''}
          {should.length ? `${should.length} to improve` : ''}
        </span>
      </div>
      {must.length ? (
        <>
          <div className="q-group">To fix: learners see something empty or broken</div>
          <ul>{must.map(row)}</ul>
        </>
      ) : null}
      {should.length ? (
        <>
          <div className="q-group">To improve</div>
          <ul>{should.map(row)}</ul>
        </>
      ) : null}
    </section>
  )
}
