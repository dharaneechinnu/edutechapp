import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Award, Bookmark, Check, Lock } from 'lucide-react'
import { coursePercent, lessonPath, lessonVerb, nextLesson, useStore } from '../store'
import { Empty, Progress, lessonIcon, lessonTone, useTitle } from '../components/ui'

export function CoursePage() {
  const { id } = useParams()
  const { data, saved, toggleSave } = useStore()
  const navigate = useNavigate()
  const course = data.courses.find((c) => c.id === id)
  useTitle(course?.title ?? 'Course')
  if (!course)
    return (
      <div className="page">
        <Empty title="Course not found">
          <Link to="/library" className="link-btn">Back to Library</Link>
        </Empty>
      </div>
    )

  const next = nextLesson(course)
  const nextTo = next ? lessonPath(course, next, data) : null
  const pct = coursePercent(course)
  const isSaved = saved.has(`c:${course.id}`)
  let n = 0

  return (
    <div className="page stack lg">
      <button className="link-btn row" style={{ gap: 6, alignSelf: 'flex-start' }} onClick={() => navigate(-1)}>
        <ArrowLeft size={16} /> Back
      </button>

      <section className="ink-band stack">
        <div className="row wrap" style={{ gap: 8 }}>
          <span className="chip">{course.tag}</span>
          <span className="caption">
            {course.lessons} lessons · {course.hours} · {course.level}
          </span>
        </div>
        <h1 className="display" style={{ maxWidth: 760 }}>{course.title}</h1>
        <div className="row" style={{ maxWidth: 520, gap: 10 }}>
          <div className="grow">
            <Progress value={pct} />
          </div>
          <span className="caption">{pct}% done</span>
        </div>
      </section>

      <div className="split">
        <div className="stack lg">
          {course.modules.map((m, mi) => (
            <section key={mi} className="stack sm">
              <h2 className="h3">{m.title}</h2>
              <div className="card" style={{ padding: 6 }}>
                {m.lessons.map((l, li) => {
                  n++
                  const to = lessonPath(course, l, data)
                  const locked = l.state === 'locked'
                  const body = (
                    <>
                      <span className="lesson-num">{String(n).padStart(2, '0')}</span>
                      <span className={`tile ${l.state === 'done' ? 'done' : lessonTone[l.type]}`}>{l.state === 'done' ? <Check size={18} /> : lessonIcon[l.type]}</span>
                      <div className="grow">
                        <div className="title">{l.title}</div>
                        <div className="caption">{l.meta}</div>
                      </div>
                      {locked ? <Lock size={16} className="muted" /> : l.state === 'current' ? <span className="chip accent">Up next</span> : null}
                    </>
                  )
                  return locked || !to ? (
                    <div key={li} className={`lesson ${l.state}`} aria-disabled={locked}>
                      {body}
                    </div>
                  ) : (
                    <Link key={li} to={to} className={`lesson ${l.state}`}>
                      {body}
                    </Link>
                  )
                })}
              </div>
            </section>
          ))}
        </div>

        <aside className="stack sticky">
          <section className="card pad stack">
            {next ? (
              <>
                <span className="label">Up next</span>
                <div className="row">
                  <span className={`tile ${lessonTone[next.type]}`}>{lessonIcon[next.type]}</span>
                  <div className="grow">
                    <div className="title">{next.title}</div>
                    <div className="caption">{next.meta}</div>
                  </div>
                </div>
                {nextTo && (
                  <Link to={nextTo} className="btn block">
                    {course.done > 0 ? 'Continue' : 'Start course'} · {lessonVerb[next.type]} <ArrowRight size={18} />
                  </Link>
                )}
              </>
            ) : (
              <>
                <span className="chip green" style={{ alignSelf: 'flex-start' }}>Course finished</span>
                <p className="small">You’ve done every lesson in this course.</p>
              </>
            )}
            <button className="btn ghost block" onClick={() => toggleSave(`c:${course.id}`)}>
              <Bookmark size={16} fill={isSaved ? 'currentColor' : 'none'} /> {isSaved ? 'Saved' : 'Save course'}
            </button>
          </section>

          {course.outcomes.length > 0 && (
            <section className="card pad stack sm">
              <h2 className="h3">You will learn</h2>
              <ul className="stack sm" style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>
                {course.outcomes.map((o) => (
                  <li key={o} className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
                    <Check size={18} style={{ color: 'var(--green)', flexShrink: 0, marginTop: 2 }} />
                    <span className="body" style={{ fontSize: 15 }}>{o}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {course.certificate && (
            <section className="card pad row tint-warm" style={{ alignItems: 'flex-start' }}>
              <Award size={22} style={{ color: 'var(--ochre-text)', flexShrink: 0 }} />
              <div className="stack sm" style={{ gap: 4 }}>
                <h2 className="title">Certificate included</h2>
                <p className="small">
                  {course.certificate.requires_project ? 'Finish every lesson and send a small project to earn it.' : course.certificate.mode === 'auto' ? 'Finish every lesson and it’s yours straight away.' : 'Finish every lesson and our team reviews it.'}
                </p>
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
