import { Link } from 'react-router-dom'
import { ArrowRight, Bot, Flame, Zap } from 'lucide-react'
import { coursePercent, lessonPath, lessonVerb, nextLesson, useStore } from '../store'
import { CourseCard, Cover, Empty, Progress, SectionHead, greeting, lessonIcon, lessonTone, useTitle } from '../components/ui'

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function Home() {
  useTitle('Home')
  const { me, data } = useStore()
  const started = data.courses.filter((c) => c.done > 0 && c.done < c.lessons)
  const fresh = data.courses.filter((c) => c.done === 0)
  const focus = started[0] ?? data.courses[0]
  const next = focus ? nextLesson(focus) : undefined
  const nextTo = focus && next ? lessonPath(focus, next, data) : null
  const first = me.name.split(' ')[0]
  const today = (new Date().getDay() + 6) % 7
  // Rough weekly activity from the streak: the last `streak` days up to today are filled.
  const filled = (i: number) => i <= today && today - i < me.streak

  return (
    <div className="page stack lg">
      <header className="stack sm">
        <h1 className="display">
          {greeting()}
          {first ? `, ${first}` : ''}
        </h1>
        <p className="body">
          {me.streak > 0 ? `You’re on a ${me.streak}-day streak. Keep it going with one small step today.` : 'One small step today starts your streak.'}
        </p>
      </header>

      <div className="split">
        <div className="stack lg">
          {focus && (
            <section className="card" style={{ overflow: 'hidden' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 220px) 1fr' }} className="continue">
                <Link to={`/courses/${focus.id}`} aria-label={focus.title}>
                  <Cover course={focus} />
                </Link>
                <div className="stack sm" style={{ padding: 20 }}>
                  <span className="label">{started.length ? 'Continue learning' : 'Start here'}</span>
                  <Link to={`/courses/${focus.id}`} className="h2">
                    {focus.title}
                  </Link>
                  <div className="row" style={{ gap: 10 }}>
                    <div className="grow">
                      <Progress value={coursePercent(focus)} />
                    </div>
                    <span className="caption">
                      {focus.done}/{focus.lessons} lessons
                    </span>
                  </div>
                  {next && (
                    <div className="row" style={{ marginTop: 6 }}>
                      <span className={`tile ${lessonTone[next.type]}`}>{lessonIcon[next.type]}</span>
                      <div className="grow">
                        <div className="title">{next.title}</div>
                        <div className="caption">{next.meta}</div>
                      </div>
                      {nextTo && (
                        <Link to={nextTo} className="btn accent sm">
                          {lessonVerb[next.type]} <ArrowRight size={16} />
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {started.length > 1 && (
            <section className="stack">
              <SectionHead title="In progress" to="/library" />
              <div className="grid">
                {started.slice(1).map((c) => (
                  <CourseCard key={c.id} course={c} />
                ))}
              </div>
            </section>
          )}

          <section className="stack">
            <SectionHead title={started.length ? 'Recommended for you' : 'All courses'} to="/library" />
            {data.courses.length === 0 ? (
              <Empty title="No courses yet">New courses will show up here.</Empty>
            ) : (
              <div className="grid">
                {(fresh.length ? fresh : data.courses).slice(0, 6).map((c) => (
                  <CourseCard key={c.id} course={c} />
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="stack sticky">
          <section className="card pad stack">
            <div className="row between">
              <h2 className="h3">This week</h2>
              <span className="stat">
                <Flame size={18} /> {me.streak} day{me.streak === 1 ? '' : 's'}
              </span>
            </div>
            <div className="bars" aria-label="Days learned this week">
              {days.map((d, i) => (
                <div key={d}>
                  <span className={i === today ? 'today' : ''} style={{ height: filled(i) ? (i === today ? '100%' : '70%') : '14%' }} />
                  <small>{d[0]}</small>
                </div>
              ))}
            </div>
            <div className="row between">
              <span className="small">Total XP</span>
              <span className="stat">
                <Zap size={16} style={{ color: 'var(--primary)' }} /> {me.xp}
              </span>
            </div>
          </section>

          {data.exercises.length > 0 && (
            <section className="card pad stack sm">
              <h2 className="h3">Practise now</h2>
              <p className="small">A short set to keep today’s streak.</p>
              {data.exercises.slice(0, 3).map((e) => (
                <Link key={e.id} to={`/practice/${e.id}`} className="lesson" style={{ padding: '10px 8px' }}>
                  <span className="tile pine">{lessonIcon.activity}</span>
                  <div className="grow">
                    <div className="title">{e.title}</div>
                    <div className="caption">
                      {e.meta} · {e.xp} XP
                    </div>
                  </div>
                </Link>
              ))}
            </section>
          )}

          {data.flags.ai_mentor !== false && (
            <Link to="/mentor" className="card pad tint-pine link stack sm">
              <div className="row">
                <Bot size={20} style={{ color: 'var(--pine-text)' }} />
                <h2 className="h3">Stuck on something?</h2>
              </div>
              <p className="small">Ask the AI mentor. It knows the lesson you are on.</p>
            </Link>
          )}
        </aside>
      </div>
    </div>
  )
}
