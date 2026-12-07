import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Bookmark, Check } from 'lucide-react'
import { allLessons, lessonPath, useStore } from '../store'
import { Empty, lessonIcon, useTitle } from '../components/ui'

/** Progress is reported at these points; 100 also finishes the lesson it was opened from. */
const MARKS = [25, 50, 75, 100]

export function Watch() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const lessonId = Number(params.get('lesson')) || undefined
  const navigate = useNavigate()
  const { data, saved, toggleSave, videoProgress, lessonDone } = useStore()
  const video = data.videos.find((v) => v.id === id)
  const course = data.courses.find((c) => c.id === video?.course)
  useTitle(video?.title ?? 'Video')
  const ref = useRef<HTMLVideoElement>(null)
  const sent = useRef(0)
  const [finished, setFinished] = useState(false)

  useEffect(() => {
    sent.current = video?.progress ?? 0
    setFinished(false)
  }, [video?.id, video?.progress])

  if (!video)
    return (
      <div className="page">
        <Empty title="Video not found">
          <Link to="/library?tab=videos" className="link-btn">Browse videos</Link>
        </Empty>
      </div>
    )

  const onTime = () => {
    const el = ref.current
    if (!el || !el.duration) return
    const pct = (el.currentTime / el.duration) * 100
    const mark = MARKS.filter((m) => pct >= m - 1).pop()
    if (mark && mark > sent.current) {
      sent.current = mark
      videoProgress(video.id, mark)
      if (mark === 100) finish()
    }
  }
  const finish = () => {
    if (finished) return
    setFinished(true)
    if (sent.current < 100) {
      sent.current = 100
      videoProgress(video.id, 100)
    }
    lessonDone(lessonId)
  }

  // What comes after this lesson in the course, if it was opened from one.
  const lessons = course ? allLessons(course) : []
  const at = lessons.findIndex((l) => (lessonId ? l.id === lessonId : l.video === video.id))
  const after = at >= 0 ? lessons[at + 1] : undefined
  const afterTo = course && after ? lessonPath(course, after, data) : null
  const isSaved = saved.has(`v:${video.id}`)

  return (
    <div className="page stack">
      <button className="link-btn row" style={{ gap: 6, alignSelf: 'flex-start' }} onClick={() => navigate(-1)}>
        <ArrowLeft size={16} /> Back
      </button>
      <div className="player">
        {video.url ? (
          <video ref={ref} src={video.url} controls autoPlay playsInline onTimeUpdate={onTime} onEnded={finish} />
        ) : (
          <div className="center-screen" style={{ minHeight: '100%', color: '#d9d3c3' }}>This video isn’t uploaded yet.</div>
        )}
      </div>
      <div className="split">
        <div className="stack sm">
          {course && (
            <Link to={`/courses/${course.id}`} className="label">
              {course.title}
            </Link>
          )}
          <h1 className="h1">{video.title}</h1>
          <p className="small">{video.duration}</p>
          <div className="row wrap" style={{ marginTop: 8 }}>
            <button className="btn ghost sm" onClick={() => toggleSave(`v:${video.id}`)}>
              <Bookmark size={16} fill={isSaved ? 'currentColor' : 'none'} /> {isSaved ? 'Saved' : 'Save'}
            </button>
            {lessonId && !finished && (
              <button className="btn ghost sm" onClick={finish}>
                <Check size={16} /> Mark as done
              </button>
            )}
            {finished && <span className="chip green">Lesson done</span>}
          </div>
        </div>
        {after && afterTo && (
          <Link to={afterTo} className="card pad link stack sm">
            <span className="label">Up next</span>
            <div className="row">
              <span className="tile">{lessonIcon[after.type]}</span>
              <div className="grow">
                <div className="title">{after.title}</div>
                <div className="caption">{after.meta}</div>
              </div>
              <ArrowRight size={18} />
            </div>
          </Link>
        )}
      </div>
    </div>
  )
}
