import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronRight, MessageCircle, Plus, Search, Share2, ThumbsUp, Trash2, X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { matchRoute } from '../nav'
import { ToastContext, type ToastCtx } from '../toast'
import { move, type StatusFilter } from '../lib'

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

const DrawerClose = createContext<() => void>(() => {})

/** Cancel button for a Drawer footer. It asks before throwing away unsaved changes. */
export function DrawerCancel({ label = 'Cancel' }: { label?: string }) {
  const close = useContext(DrawerClose)
  return (
    <button type="button" className="btn outline cancel-btn" onClick={close}>
      {label}
    </button>
  )
}


const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Drawer({
  title,
  onClose,
  children,
  footer,
  wide,
  readOnly,
  dirty,
  onSave,
  page,
  aside,
}: {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  /** View-only roles: fields can't be changed and Save/Delete are replaced by Close. */
  readOnly?: boolean
  /** Unsaved changes: closing asks first. */
  dirty?: boolean
  /** Ctrl/Cmd + S runs this (pass undefined while saving isn't allowed). */
  onSave?: () => void
  /**
   * Full-page edit view (the standard CMS pattern for content: Strapi, Payload, Shopify).
   * `wide` editors are pages too. Without it, a side panel for quick settings.
   */
  page?: boolean
  /** Right-hand sidebar in page view: status, publishing, details. */
  aside?: ReactNode
}) {
  const asPage = page || wide
  const { pathname } = useLocation()
  const parent = matchRoute(pathname)
  const [asking, setAsking] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const guard = useRef({ dirty: false, onSave, onClose, asking })
  useEffect(() => {
    guard.current = { dirty: !!dirty && !readOnly, onSave: readOnly ? undefined : onSave, onClose, asking }
  })
  const close = useCallback(() => (guard.current.dirty ? setAsking(true) : guard.current.onClose()), [])

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    // Start in the first field so editors can type straight away.
    const fields = panel.current?.querySelectorAll<HTMLElement>('.drawer-body input:not([type=radio]):not([type=checkbox]):not([type=file]):not([readonly]), .drawer-body textarea, .drawer-body select')
    const first = [...(fields ?? [])].find((n) => n.offsetParent !== null)
    ;(readOnly || !first ? panel.current : first)?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (guard.current.asking || document.querySelector(".dialog")) return
      if (e.key === 'Escape') close()
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        guard.current.onSave?.()
      } else if (e.key === 'Tab' && panel.current) {
        // Keep keyboard focus inside the panel.
        const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.offsetParent !== null)
        if (!items.length) return
        const [a, z] = [items[0], items[items.length - 1]]
        const to = e.shiftKey && document.activeElement === a ? z : !e.shiftKey && document.activeElement === z ? a : null
        if (to) {
          e.preventDefault()
          to.focus()
        }
      }
    }
    // Leaving the page (refresh, close tab) with unsaved changes asks too.
    const onUnload = (e: BeforeUnloadEvent) => guard.current.dirty && e.preventDefault()
    window.addEventListener('keydown', onKey)
    window.addEventListener('beforeunload', onUnload)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (asPage) panel.current?.scrollTo({ top: 0 })
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('beforeunload', onUnload)
      document.body.style.overflow = prev
      back?.focus?.({ preventScroll: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const confirmDiscard = asking ? (
    <Confirm
      title="Discard your changes?"
      text="You have edits that aren't saved yet."
      action="Discard"
      cancel="Keep editing"
      onYes={() => {
        setAsking(false)
        onClose()
      }}
      onNo={() => setAsking(false)}
    />
  ) : null

  if (asPage) {
    const actions = readOnly ? <DrawerCancel label="Close" /> : footer
    return (
      <DrawerClose.Provider value={close}>
        <section ref={panel} tabIndex={-1} className="editor" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
          <header className="editor-head">
            <button className="icon-btn" onClick={close} aria-label={`Back to ${parent?.label ?? 'list'}`} title={`Back to ${parent?.label ?? 'list'} (Esc)`}>
              <ArrowLeft size={17} />
            </button>
            <nav className="crumbs grow" aria-label="Breadcrumb">
              <button className="crumb-link hide-sm" onClick={close}>
                {parent?.label ?? 'Back'}
              </button>
              <ChevronRight size={14} className="hide-sm" />
              <b className="truncate">{title}</b>
              {dirty && !readOnly ? <span className="pill orange" style={{ marginLeft: 4 }}>Unsaved</span> : null}
            </nav>
            <div className="editor-actions">{actions}</div>
          </header>
          <div className={`editor-body ${aside ? 'has-aside' : ''}`}>
            <div className={`editor-main card card-pad drawer-body ${readOnly ? 'ro' : ''}`} onBeforeInputCapture={readOnly ? (e) => e.preventDefault() : undefined}>
              {readOnly ? <div className="ro-note">View only · your role can't change this</div> : null}
              {children}
            </div>
            {aside ? <aside className={`editor-aside ${readOnly ? 'ro' : ''}`}>{aside}</aside> : null}
          </div>
        </section>
        {confirmDiscard}
      </DrawerClose.Provider>
    )
  }

  return (
    <DrawerClose.Provider value={close}>
      <div className="overlay" onClick={close} />
      <aside ref={panel} tabIndex={-1} className={`drawer ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <div className="drawer-head">
          <h2 className="grow truncate">{title}</h2>
          {dirty && !readOnly ? <span className="pill draft">Unsaved</span> : null}
          <button className="icon-btn" onClick={close} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className={`drawer-body ${readOnly ? 'ro' : ''}`} onBeforeInputCapture={readOnly ? (e) => e.preventDefault() : undefined}>
          {readOnly ? <div className="ro-note">View only · your role can't change this</div> : null}
          {children}
        </div>
        {readOnly ? (
          <div className="drawer-foot">
            <DrawerCancel label="Close" />
          </div>
        ) : footer ? (
          <div className="drawer-foot">{footer}</div>
        ) : null}
      </aside>
      {confirmDiscard}
    </DrawerClose.Provider>
  )
}

export function Confirm({ title, text, action = 'Delete', cancel = 'Cancel', onYes, onNo }: { title: string; text?: string; action?: string; cancel?: string; onYes: () => void; onNo: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onNo()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onNo])
  return (
    <>
      <div className="overlay" style={{ zIndex: 42 }} onClick={onNo} />
      <div className="dialog" role="alertdialog" aria-modal="true" aria-label={title} style={{ zIndex: 43 }}>
        <h2>{title}</h2>
        {text ? <div className="muted">{text}</div> : null}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
          <button className="btn outline" onClick={onNo}>
            {cancel}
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

/** The "Status" box in an editor's sidebar: whether learners can see this item. */
export function PublishPanel({ live, onChange, meta }: { live: boolean; onChange: (v: boolean) => void; meta?: { label: string; value: ReactNode }[] }) {
  return (
    <>
      <div className="card panel">
        <div className="panel-head">
          <h3>Status</h3>
          <Status live={live} />
        </div>
        <label className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }}>
          <span style={{ fontWeight: 500 }}>Show in app</span>
          <Switch checked={live} onChange={onChange} label="Show in app" />
        </label>
        <p className="small muted" style={{ margin: 0 }}>
          {live ? 'Learners can see this in the app.' : 'Only your team can see this. Turn on to show it to learners.'}
        </p>
      </div>
      {meta?.length ? (
        <div className="card panel">
          <div className="panel-head">
            <h3>Details</h3>
          </div>
          <dl className="meta">
            {meta.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </>
  )
}

/** All / Live / Draft tabs above a content list, with counts. */
export function StatusTabs<T extends { is_published?: boolean }>({ items, value, onChange }: { items: T[]; value: StatusFilter; onChange: (v: StatusFilter) => void }) {
  const live = items.filter((x) => x.is_published).length
  const tabs: [StatusFilter, string, number][] = [
    ['all', 'All', items.length],
    ['live', 'Live', live],
    ['draft', 'Draft', items.length - live],
  ]
  return (
    <div className="tabs" role="tablist" aria-label="Filter by status">
      {tabs.map(([k, label, n]) => (
        <button key={k} role="tab" aria-selected={value === k} className="tab" onClick={() => onChange(k)}>
          {label} <span className="tab-count">{n}</span>
        </button>
      ))}
    </div>
  )
}
