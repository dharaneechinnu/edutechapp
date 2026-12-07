import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Code2, FileText, PlayCircle } from 'lucide-react'
import type { Course, LessonType } from '../api'
import { coursePercent, useStore } from '../store'

export function Logo({ withName = true }: { withName?: boolean }) {
  return (
    <Link to="/" className="brand" aria-label="Curiomate home">
      <div className="logo" aria-hidden>{'{'}</div>
      {withName && <span>Curiomate</span>}
    </Link>
  )
}

export function Progress({ value, green }: { value: number; green?: boolean }) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className={`progress${green ? ' green' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
      <span style={{ width: `${v}%` }} />
    </div>
  )
}

export function SectionHead({ title, to, action = 'See all' }: { title: string; to?: string; action?: string }) {
  return (
    <div className="section-head">
      <h2 className="h2">{title}</h2>
      {to && (
        <Link to={to} className="link-btn">
          {action} ›
        </Link>
      )}
    </div>
  )
}

export function Cover({ course }: { course: Course }) {
  return (
    <div className="cover">
      {course.cover ? (
        <img src={course.cover} alt="" loading="lazy" />
      ) : (
        <div className="cover-code" aria-hidden>
          <div className="file">{course.code?.file || `${course.id}.txt`}</div>
          {(course.code?.lines ?? []).slice(0, 4).map((l, i) => (
            <div key={i}>
              <span className="ln">{i + 1}</span>
              {l}
            </div>
          ))}
        </div>
      )}
      <div className="cover-tag">
        <span className="chip">{course.tag}</span>
      </div>
    </div>
  )
}

export function CourseCard({ course }: { course: Course }) {
  const pct = coursePercent(course)
  return (
    <Link to={`/courses/${course.id}`} className="card link course-card">
      <Cover course={course} />
      <div className="stack sm" style={{ padding: 16 }}>
        <h3 className="h3 clamp2">{course.title}</h3>
        <p className="caption">
          {course.lessons} lessons · {course.hours} · {course.level}
        </p>
        {pct > 0 && (
          <div className="row" style={{ gap: 10 }}>
            <div className="grow">
              <Progress value={pct} />
            </div>
            <span className="caption">{pct}%</span>
          </div>
        )}
      </div>
    </Link>
  )
}

export const lessonIcon: Record<LessonType, ReactNode> = {
  video: <PlayCircle size={18} />,
  doc: <FileText size={18} />,
  activity: <Code2 size={18} />,
}
export const lessonTone: Record<LessonType, string> = { video: 'accent', doc: 'ochre', activity: 'pine' }

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty stack sm" style={{ alignItems: 'center' }}>
      <BookOpen size={26} />
      <p className="title" style={{ color: 'var(--text)' }}>{title}</p>
      {children && <div className="small">{children}</div>}
    </div>
  )
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="center-screen">
      <div className="stack sm" style={{ alignItems: 'center' }}>
        <div className="spinner" role="status" aria-label={label} />
        <span className="small">{label}</span>
      </div>
    </div>
  )
}

export function Toast() {
  const { toastText } = useStore()
  if (!toastText) return null
  return (
    <div className="toast" role="status" aria-live="polite">
      {toastText}
    </div>
  )
}

export function Modal({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  )
}

/** Sets the browser tab title while a page is open. */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · Curiomate` : 'Curiomate: learn to code'
  }, [title])
}

export const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export const fmtDate = (iso: string, withTime = false) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : { year: 'numeric' }) })
