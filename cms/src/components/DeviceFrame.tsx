import { BatteryFull, Signal, Wifi } from 'lucide-react'
import type { ReactNode } from 'react'
import type { DeviceOs } from '../hooks/useDeviceOs'

const OPTIONS: { value: DeviceOs; label: string }[] = [
  { value: 'ios', label: 'iPhone' },
  { value: 'android', label: 'Android' },
]

/** iPhone / Android switch shown above a preview. */
export function OsSwitch({ value, onChange }: { value: DeviceOs; onChange: (os: DeviceOs) => void }) {
  return (
    <div className="os-switch" role="radiogroup" aria-label="Preview on">
      {OPTIONS.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/**
 * A phone drawn the way each system looks: iPhone with the Dynamic Island and home indicator,
 * Android with a punch-hole camera and the gesture bar. Children sit inside the safe area, like the app.
 * `dark` switches the status bar to light marks for a dark screen.
 */
export function DeviceFrame({ os, dark, background, children, label }: { os: DeviceOs; dark?: boolean; background?: string; children: ReactNode; label?: string }) {
  return (
    <div className={`device ${os}${dark ? ' dark' : ''}`} role="img" aria-label={label ?? `Preview on ${os === 'ios' ? 'an iPhone' : 'an Android phone'}`}>
      <div className="device-screen" style={background ? { background } : undefined}>
        <div className="device-status" aria-hidden>
          <span className="device-time">9:41</span>
          <span className="device-cam" />
          <span className="device-icons">
            {os === 'ios' ? (
              <>
                <Signal size={13} strokeWidth={2.6} />
                <Wifi size={13} strokeWidth={2.6} />
                <BatteryFull size={17} strokeWidth={2} />
              </>
            ) : (
              <>
                <Wifi size={12} strokeWidth={2.6} />
                <Signal size={12} strokeWidth={2.6} />
                <BatteryFull size={15} strokeWidth={2} />
              </>
            )}
          </span>
        </div>
        <div className="device-body">{children}</div>
        <div className="device-home" aria-hidden />
      </div>
    </div>
  )
}
