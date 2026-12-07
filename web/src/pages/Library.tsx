import { Link, useSearchParams } from 'react-router-dom'
import { Bookmark, Check, PlayCircle } from 'lucide-react'
import { useStore } from '../store'
import { CourseCard, Empty, Progress, lessonIcon, useTitle } from '../components/ui'

const TABS = [
  ['courses', 'Courses'],
  ['videos', 'Videos'],
  ['notes', 'Notes'],
  ['practice', 'Practice'],
  ['saved', 'Saved'],
] as const
type Tab = (typeof TABS)[number][0]

export function LibraryPage() {
  useTitle('Library')
  const { data, saved, notesRead, toggleSave } = useStore()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find(([k]) => k === params.get('tab'))?.[0] ?? 'courses') as Tab
  const courseTitle = (id?: string | null) => data.courses.find((c) => c.id === id)?.title ?? ''

  const savedVideos = data.videos.filter((v) => saved.has(`v:${v.id}`))
  const savedNotes = data.notes.filter((n) => saved.has(`n:${n.id}`))
  const savedCourses = data.courses.filter((c) => saved.has(`c:${c.id}`))
  const savedReels = data.reels.filter((r) => saved.has(`r:${r.id}`))

  return (
    <div className="page stack lg">
      <header className="stack sm">
        <h1 className="h1">Library</h1>
        <p className="small">Everything you can learn, in one place.</p>
      </header>
      <div className="tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setParams(k === 'courses' ? {} : { tab: k }, { replace: true })}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'courses' &&
        (data.courses.length ? (
          <div className="grid">
            {data.courses.map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </div>
        ) : (
          <Empty title="No courses yet" />
        ))}

      {tab === 'videos' &&
        (data.videos.length ? (
          <div className="grid">
            {data.videos.map((v) => (
              <div key={v.id} className="card pad stack sm">
                <div className="row">
                  <span className="tile accent">
                    <PlayCircle size={18} />
                  </span>
                  <div className="grow">
                    <Link to={`/watch/${v.id}`} className="title clamp2">
                      {v.title}
                    </Link>
                    <div className="caption">
                      {courseTitle(v.course)} · {v.duration}
                    </div>
                  </div>
                  <SaveBtn on={saved.has(`v:${v.id}`)} onClick={() => toggleSave(`v:${v.id}`)} />
                </div>
                {v.progress > 0 && <Progress value={v.progress} green={v.progress >= 100} />}
              </div>
            ))}
          </div>
        ) : (
          <Empty title="No videos yet" />
        ))}

      {tab === 'notes' &&
        (data.notes.length ? (
          <div className="grid">
            {data.notes.map((n) => (
              <div key={n.id} className="card pad row" style={{ alignItems: 'flex-start' }}>
                <span className={`tile ${notesRead.has(n.id) ? 'done' : 'ochre'}`}>{notesRead.has(n.id) ? <Check size={18} /> : lessonIcon.doc}</span>
                <div className="grow stack sm" style={{ gap: 2 }}>
                  <Link to={`/notes/${n.id}`} className="title clamp2">
                    {n.title}
                  </Link>
                  <div className="caption">
                    {n.kind} · {n.read}
                  </div>
                </div>
                <SaveBtn on={saved.has(`n:${n.id}`)} onClick={() => toggleSave(`n:${n.id}`)} />
              </div>
            ))}
          </div>
        ) : (
          <Empty title="No notes yet" />
        ))}

      {tab === 'practice' &&
        (data.exercises.length ? (
          <div className="grid">
            {data.exercises.map((e) => (
              <Link key={e.id} to={`/practice/${e.id}`} className="card pad link row">
                <span className="tile pine">{lessonIcon.activity}</span>
                <div className="grow">
                  <div className="title">{e.title}</div>
                  <div className="caption">
                    {e.meta} · {e.xp} XP
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <Empty title="No practice sets yet" />
        ))}

      {tab === 'saved' &&
        (savedCourses.length + savedVideos.length + savedNotes.length + savedReels.length === 0 ? (
          <Empty title="Nothing saved yet">Tap the bookmark on a video, note or reel to keep it here.</Empty>
        ) : (
          <div className="stack">
            {[...savedCourses.map((c) => ({ id: `c:${c.id}`, to: `/courses/${c.id}`, title: c.title, meta: `Course · ${c.lessons} lessons`, icon: lessonIcon.activity, tone: 'pine' })),
              ...savedVideos.map((v) => ({ id: `v:${v.id}`, to: `/watch/${v.id}`, title: v.title, meta: `Video · ${v.duration}`, icon: lessonIcon.video, tone: 'accent' })),
              ...savedNotes.map((n) => ({ id: `n:${n.id}`, to: `/notes/${n.id}`, title: n.title, meta: `${n.kind} · ${n.read}`, icon: lessonIcon.doc, tone: 'ochre' })),
              ...savedReels.map((r) => ({ id: `r:${r.id}`, to: `/reels?r=${r.id}`, title: r.title, meta: `Reel · ${r.duration}`, icon: lessonIcon.video, tone: '' })),
            ].map((s) => (
              <div key={s.id} className="card pad row">
                <span className={`tile ${s.tone}`}>{s.icon}</span>
                <Link to={s.to} className="grow">
                  <div className="title">{s.title}</div>
                  <div className="caption">{s.meta}</div>
                </Link>
                <SaveBtn on onClick={() => toggleSave(s.id)} />
              </div>
            ))}
          </div>
        ))}
    </div>
  )
}

export function SaveBtn({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button className={`icon-btn${on ? ' on' : ''}`} onClick={onClick} aria-pressed={on} aria-label={on ? 'Remove from saved' : 'Save'}>
      <Bookmark size={18} fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}
