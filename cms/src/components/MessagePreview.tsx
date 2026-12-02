import { X } from 'lucide-react'
import type { InAppMessage, MessageText } from '../api'
import { MESSAGE_COLORS, MESSAGE_ICONS } from '../messageLook'

type Props = { m: Partial<InAppMessage>; text: MessageText; image: string | null }

/** A phone showing the message the way the app draws it. */
export function MessagePreview({ m, text, image }: Props) {
  const color = MESSAGE_COLORS[m.color ?? 'blue']
  const Icon = MESSAGE_ICONS[m.icon ?? 'none']?.Icon
  const title = text.title || 'Your title'
  const dismiss = text.dismiss_label || (text.button_label ? 'Not now' : 'Close')

  const art = image ? (
    <img className="mp-img" src={image} alt="" />
  ) : Icon ? (
    <div className="mp-icon" style={{ background: color.soft, color: color.main }}>
      <Icon size={m.style === 'page' ? 40 : 26} />
    </div>
  ) : null

  const buttons = (
    <div className="mp-actions">
      {text.button_label ? (
        <span className="mp-btn" style={{ background: color.main }}>
          {text.button_label}
        </span>
      ) : null}
      <span className="mp-btn ghost">{dismiss}</span>
    </div>
  )

  return (
    <div className="phone" aria-label="Preview on a phone">
      <div className="phone-screen">
        {/* A rough Home screen behind the message */}
        <div className="mp-app" aria-hidden>
          <div className="mp-bar" />
          <div className="mp-line w60" />
          <div className="mp-card" />
          <div className="mp-line w40" />
          <div className="mp-row">
            <div className="mp-tile" />
            <div className="mp-tile" />
          </div>
          <div className="mp-tabs" />
        </div>

        {m.style === 'banner' ? (
          <div className="mp-banner" style={{ borderLeftColor: color.main }}>
            {Icon && !image ? (
              <div className="mp-icon sm" style={{ background: color.soft, color: color.main }}>
                <Icon size={16} />
              </div>
            ) : image ? (
              <img className="mp-thumb" src={image} alt="" />
            ) : null}
            <div className="grow">
              <div className="mp-title sm">{title}</div>
              {text.body ? <div className="mp-body sm">{text.body}</div> : null}
              {text.button_label ? (
                <div className="mp-link" style={{ color: color.main }}>
                  {text.button_label} →
                </div>
              ) : null}
            </div>
            <X size={14} className="mp-x" />
          </div>
        ) : m.style === 'page' ? (
          <div className="mp-page" style={{ background: `linear-gradient(180deg, ${color.soft} 0%, #fff 55%)` }}>
            <X size={16} className="mp-x page" />
            <div className="grow mp-center">
              {art}
              <div className="mp-title lg">{title}</div>
              {text.body ? <div className="mp-body">{text.body}</div> : null}
            </div>
            {buttons}
          </div>
        ) : (
          <>
            <div className="mp-dim" />
            <div className="mp-popup">
              {art}
              <div className="mp-title">{title}</div>
              {text.body ? <div className="mp-body">{text.body}</div> : null}
              {buttons}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
