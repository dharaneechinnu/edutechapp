import { Award, ChevronLeft, Code, Film, Play, Zap, type LucideIcon } from 'lucide-react'
import type { Notice } from '../api/client'
import { DeviceFrame, OsSwitch } from './DeviceFrame'
import { useDeviceOs } from '../hooks/useDeviceOs'

// Same icon and fill per kind as the app's Notifications screen (mobile-app/src/app/notifications.tsx).
const LOOK: Record<string, { Icon: LucideIcon; bg: string }> = {
  code: { Icon: Code, bg: '#5B3CC4' },
  flame: { Icon: Zap, bg: '#A84A06' },
  reel: { Icon: Film, bg: '#0A6B4B' },
  play: { Icon: Play, bg: '#0A6B4B' },
  badge: { Icon: Award, bg: '#FFB020' },
}

/** The notification at the top of the app's Notifications screen, on an iPhone or an Android phone. */
export function NoticePreview({ n, opens }: { n: Partial<Notice>; opens: string }) {
  const [os, setOs] = useDeviceOs()
  const look = LOOK[n.icon ?? 'play'] ?? LOOK.play
  const title = n.title?.trim() || 'Your title'
  return (
    <div>
      <div className="preview-head">
        <h3 className="section-title">Preview</h3>
        <OsSwitch value={os} onChange={setOs} />
      </div>
      <DeviceFrame os={os} background="#F5F7F6" label={`${title}, previewed in the app's Notifications screen on ${os === 'ios' ? 'an iPhone' : 'an Android phone'}`}>
        <div className="np">
          <div className="np-head">
            <ChevronLeft size={18} />
            <b>Notifications</b>
            <span>Mark all read</span>
          </div>
          <div className="np-group">Today</div>
          <div className="np-card">
            <div className="np-row unread">
              <span className="np-icon" style={{ background: look.bg }}>
                <look.Icon size={15} color="#FFFFFF" />
              </span>
              <span className="np-text">
                <b>{title}</b>
                {n.sub ? <span>{n.sub}</span> : null}
              </span>
              <span className="np-meta">
                <span>now</span>
                <i />
              </span>
            </div>
            <div className="np-row ghost" aria-hidden>
              <span className="np-icon" />
              <span className="np-text"><em /><em className="short" /></span>
            </div>
            <div className="np-row ghost" aria-hidden>
              <span className="np-icon" />
              <span className="np-text"><em /><em className="short" /></span>
            </div>
          </div>
          {n.is_published === false ? <div className="np-off">Hidden: learners won't see this until “Show in app” is on.</div> : null}
        </div>
      </DeviceFrame>
      <div className="small muted preview-note">Tapping it opens {opens}</div>
    </div>
  )
}
