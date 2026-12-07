import { Film, Link2, Upload, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { mediaSrc, uploadMedia } from '../api/mediaUpload'

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

/**
 * The reel's video: upload a file (with progress) or
 * paste a link, and see it play right here. The length is read from the video itself.
 */
export function VideoField({
  value,
  onChange,
  onDuration,
  poster,
  disabled,
}: {
  value: string
  onChange: (v: string) => void
  /** Length in m:ss, read once the video loads. */
  onDuration?: (mss: string) => void
  poster?: string | null
  disabled?: boolean
}) {
  const [pct, setPct] = useState<number | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [mode, setMode] = useState<'upload' | 'link'>(value && !value.startsWith('/media/') ? 'link' : 'upload')
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)

  const send = async (file: File) => {
    setErr(null)
    if (!file.type.startsWith('video/')) return setErr('Choose a video file (MP4, WebM or MOV).')
    if (file.size > 200 * 1024 * 1024) return setErr('The video is over 200 MB. Shorten or compress it first.')
    abort.current = new AbortController()
    setPct(0)
    try {
      const up = await uploadMedia(file, 'video', setPct, abort.current.signal)
      onChange(up.path)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setPct(null)
      abort.current = null
    }
  }

  return (
    <div className="vfield">
      {value ? (
        <div className="vfield-preview">
          <video
            key={value}
            src={mediaSrc(value)}
            poster={poster ?? undefined}
            controls
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration
              if (onDuration && Number.isFinite(d) && d > 0) onDuration(fmt(d))
            }}
            onError={() => setErr("This video can't be played here. Check the link or upload it again.")}
          />
          {!disabled ? (
            <button type="button" className="btn outline sm" onClick={() => (onChange(''), setErr(null))}>
              <X size={14} /> Replace video
            </button>
          ) : null}
        </div>
      ) : pct !== null ? (
        <div className="vfield-drop" aria-live="polite">
          <div className="vfield-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Uploading">
            <span style={{ width: `${pct}%` }} />
          </div>
          <div className="small">
            Uploading… <b className="num">{pct}%</b>
          </div>
          <button type="button" className="btn ghost sm" onClick={() => abort.current?.abort()}>
            Cancel upload
          </button>
        </div>
      ) : (
        <>
          <div className="seg" role="group" aria-label="Video source" style={{ justifySelf: 'start' }}>
            <button type="button" aria-pressed={mode === 'upload'} onClick={() => setMode('upload')}>
              <Upload size={14} /> Upload
            </button>
            <button type="button" aria-pressed={mode === 'link'} onClick={() => setMode('link')}>
              <Link2 size={14} /> Link
            </button>
          </div>
          {mode === 'upload' ? (
            <label
              className={`vfield-drop ${drag ? 'over' : ''}`}
              onDragOver={(e) => (e.preventDefault(), setDrag(true))}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDrag(false)
                const f = e.dataTransfer.files[0]
                if (f && !disabled) send(f)
              }}
            >
              <Film size={26} className="muted" aria-hidden />
              <span>
                <b>Drop a video here</b> or <span className="link">choose a file</span>
              </span>
              <span className="small muted">MP4, WebM or MOV · up to 200 MB · vertical 9:16 looks best</span>
              <input ref={input} type="file" accept="video/mp4,video/webm,video/quicktime" hidden disabled={disabled} onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
            </label>
          ) : (
            <input className="input" placeholder="https://… link to an MP4 or WebM file" disabled={disabled} onBlur={(e) => e.target.value.trim() && onChange(e.target.value.trim())} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), (e.target as HTMLInputElement).blur())} />
          )}
        </>
      )}
      {err ? <div className="small" style={{ color: 'var(--danger)' }}>{err}</div> : null}
    </div>
  )
}
