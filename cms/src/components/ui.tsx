import { ArrowDown, ArrowUp, Check, MessageCircle, Plus, Search, Share2, ThumbsUp, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ToastContext, type ToastCtx } from '../toast'
import { move } from '../lib'

// ---------- toast ----------


export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback<ToastCtx>((text, kind = 'ok') => {
    window.clearTimeout(timer.current)
    setMsg({ text, kind })
    timer.current = window.setTimeout(() => setMsg(null), 2600)
  }, [])
  return (
    <ToastContext.Provider value={show}>
      {children}
      {msg ? (
        <div className={`toast ${msg.kind === 'err' ? 'err' : ''}`} role="status">
          {msg.kind === 'ok' ? <Check size={16} /> : <X size={16} />}
          {msg.text}
        </div>
      ) : null}
    </ToastContext.Provider>
  )
}

// ---------- basics ----------

export function Spinner() {
  return (
    <div className="center">
      <div className="spinner" aria-label="Loading" />
    </div>
  )
}

export function Empty({ icon, title, action }: { icon: ReactNode; title: string; action?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <div style={{ fontWeight: 600 }}>{title}</div>
      {action}
    </div>
  )
}

export function Status({ live }: { live: boolean }) {
  return <span className={`pill ${live ? 'live' : 'draft'}`}>{live ? 'Live' : 'Draft'}</span>
}

export function Counts({ likes, shares, comments }: { likes?: number; shares?: number; comments?: number }) {
  return (
    <span className="counts num">
      {likes !== undefined ? (
        <span title="Likes">
          <ThumbsUp size={14} /> {likes}
        </span>
      ) : null}
      {shares !== undefined ? (
        <span title="Shares">
          <Share2 size={14} /> {shares}
        </span>
      ) : null}
      {comments !== undefined ? (
        <span title="Comments">
          <MessageCircle size={14} /> {comments}
        </span>
      ) : null}
    </span>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" className="switch" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} />
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  )
}

export function SearchBox({ value, onChange, placeholder = 'Search' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="search">
      <Search size={16} />
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  )
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------- side panel (forms) ----------

export function Drawer({
  title,
  onClose,
  children,
  footer,
  wide,
  readOnly,
}: {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  /** View-only roles: fields can't be changed and Save/Delete are replaced by Close. */
  readOnly?: boolean
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <aside className={`drawer ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">
        <div className="drawer-head">
          <h2 className="grow truncate">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className={`drawer-body ${readOnly ? 'ro' : ''}`} onBeforeInputCapture={readOnly ? (e) => e.preventDefault() : undefined}>
          {readOnly ? <div className="ro-note">View only · your role can't change this</div> : null}
          {children}
        </div>
        {readOnly ? (
          <div className="drawer-foot">
            <button className="btn outline" onClick={onClose}>
              Close
            </button>
          </div>
        ) : footer ? (
          <div className="drawer-foot">{footer}</div>
        ) : null}
      </aside>
    </>
  )
}

export function Confirm({ title, text, action = 'Delete', onYes, onNo }: { title: string; text?: string; action?: string; onYes: () => void; onNo: () => void }) {
  return (
    <>
      <div className="overlay" onClick={onNo} />
      <div className="dialog" role="alertdialog" aria-modal="true">
        <h2>{title}</h2>
        {text ? <div className="muted">{text}</div> : null}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
          <button className="btn outline" onClick={onNo}>
            Cancel
          </button>
          <button className="btn danger" onClick={onYes} autoFocus>
            {action}
          </button>
        </div>
      </div>
    </>
  )
}

// ---------- list editors ----------


export function RowTools({ onUp, onDown, onDelete, label }: { onUp?: () => void; onDown?: () => void; onDelete: () => void; label: string }) {
  return (
    <>
      {onUp ? (
        <button type="button" className="icon-btn" onClick={onUp} aria-label={`Move ${label} up`}>
          <ArrowUp size={15} />
        </button>
      ) : null}
      {onDown ? (
        <button type="button" className="icon-btn" onClick={onDown} aria-label={`Move ${label} down`}>
          <ArrowDown size={15} />
        </button>
      ) : null}
      <button type="button" className="icon-btn danger" onClick={onDelete} aria-label={`Remove ${label}`}>
        <Trash2 size={15} />
      </button>
    </>
  )
}

/** Edit a list of short strings (outcomes, options, code lines…). */
export function StringList({ value, onChange, placeholder, mono, addLabel = 'Add' }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; mono?: boolean; addLabel?: string }) {
  return (
    <div className="stack" style={{ gap: 8 }}>
      {value.map((v, i) => (
        <div className="list-row" key={i}>
          <input
            className={`input ${mono ? 'mono' : ''}`}
            value={v}
            placeholder={placeholder}
            onChange={(e) => onChange(value.map((x, k) => (k === i ? e.target.value : x)))}
          />
          <RowTools label="item" onUp={i ? () => onChange(move(value, i, -1)) : undefined} onDelete={() => onChange(value.filter((_, k) => k !== i))} />
        </div>
      ))}
      <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => onChange([...value, ''])}>
        <Plus size={15} /> {addLabel}
      </button>
    </div>
  )
}
