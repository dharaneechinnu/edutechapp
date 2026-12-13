import { Bookmark, Check, Film, Heart, MessageCircle, Send, Volume2 } from 'lucide-react'
import { useState } from 'react'
import type { Reel } from '../api/client'
import { mediaSrc } from '../api/mediaUpload'
import { useDeviceOs } from '../hooks/useDeviceOs'
import { DeviceFrame, OsSwitch } from './DeviceFrame'

/**
 * The reel as learners see it in the app's Reels tab (mobile-app/src/app/(tabs)/reels.tsx): the video full
 * screen, the like / comment / share rail on the right, and the course, title and caption at the bottom.
 * "Quick check" shows the question card that follows the reel.
 */
export function ReelPreview({ r, courseTitle }: { r: Partial<Reel>; courseTitle?: string }) {
  const [os, setOs] = useDeviceOs()
  const hasQuiz = !!r.quiz_question?.trim()
  const [view, setView] = useState<'reel' | 'quiz'>('reel')
  const showing = hasQuiz ? view : 'reel'
  const title = r.title?.trim() || 'Your reel title'
  const options = (r.quiz_options ?? []).map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o)

  return (
    <div>
      <div className="preview-head">
        <h3 className="section-title">Preview</h3>
        <OsSwitch value={os} onChange={setOs} />
      </div>
      {hasQuiz ? (
        <div className="os-switch rp-tabs" role="radiogroup" aria-label="Show">
          <button type="button" role="radio" aria-checked={showing === 'reel'} className={showing === 'reel' ? 'on' : ''} onClick={() => setView('reel')}>Reel</button>
          <button type="button" role="radio" aria-checked={showing === 'quiz'} className={showing === 'quiz' ? 'on' : ''} onClick={() => setView('quiz')}>Quick check</button>
        </div>
      ) : null}
      <DeviceFrame os={os} dark background="#000000" label={`${title}, previewed in the app's Reels tab on ${os === 'ios' ? 'an iPhone' : 'an Android phone'}`}>
        <div className="rp">
          {r.video_url ? (
            <video key={r.video_url} className="rp-video" src={mediaSrc(r.video_url)} poster={r.cover ?? undefined} muted loop autoPlay playsInline preload="metadata" />
          ) : (
            <div className="rp-empty">
              <Film size={28} aria-hidden />
              <span>Add a video to see it here</span>
            </div>
          )}
          <div className="rp-shade" aria-hidden />
          <span className="rp-sound" aria-hidden><Volume2 size={14} /></span>

          <div className="rp-rail" aria-hidden>
            <span><Heart size={22} /><small>{r.stats?.likes ?? 'Like'}</small></span>
            <span><MessageCircle size={22} /><small>{r.stats?.comments ?? 'Comment'}</small></span>
            <span><Send size={21} /><small>{r.stats?.shares ?? 'Share'}</small></span>
            <span><Bookmark size={21} /><small>Save</small></span>
          </div>

          <div className="rp-caption">
            <div className="rp-course">
              <b className="truncate">{courseTitle || 'Choose a course'}</b>
              <span className="rp-open">Open</span>
            </div>
            {r.topic?.trim() ? <span className="rp-topic">{r.topic.trim()}</span> : null}
            <p className="rp-title">{title}</p>
            {r.description?.trim() ? <p className="rp-desc">{r.description.trim()}</p> : null}
          </div>
          <div className="rp-progress" aria-hidden><i /></div>

          {showing === 'quiz' ? (
            <div className="rp-quiz">
              <div className="rp-quiz-card">
                <span className="rp-quiz-kicker">Quick check</span>
                <p className="rp-quiz-q">{r.quiz_question}</p>
                <div className="rp-quiz-opts">
                  {options.map(({ o, i }) => (
                    <span key={i} className={`rp-quiz-opt${i === r.quiz_answer ? ' right' : ''}`}>
                      <span className="grow">{o}</span>
                      {i === r.quiz_answer ? <Check size={14} aria-label="Right answer" /> : null}
                    </span>
                  ))}
                </div>
                {r.quiz_why?.trim() ? <p className="rp-quiz-why">{r.quiz_why.trim()}</p> : null}
              </div>
            </div>
          ) : null}
        </div>
      </DeviceFrame>
      <div className="small muted preview-note">
        {r.is_published ? 'Live: learners see this in the Reels tab.' : 'Draft: only your team can see it until you publish.'}
        {hasQuiz && showing === 'quiz' ? ' Learners only see which answer is right after they pick one.' : ''}
      </div>
    </div>
  )
}
