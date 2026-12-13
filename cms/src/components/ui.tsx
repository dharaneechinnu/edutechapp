import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, ChevronUp, Copy, Eye, EyeOff, Layers, MessageCircle, Plus, RotateCcw, Search, Share2, ThumbsUp, Trash2, X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { EditorBar } from '../lib/editorBar'
import { matchRoute } from '../config/nav'
import { ToastContext, type ToastAction, type ToastCtx } from '../lib/toast'
import { move, type StatusFilter } from '../lib/utils'

// ---------- toast ----------


export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<{ text: string; kind: 'ok' | 'err'; action?: ToastAction; id: number; leaving?: boolean } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const hide = useCallback(() => {
    // Fade out first, then remove, so the toast doesn't blink away.
    setMsg((m) => (m ? { ...m, leaving: true } : m))
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMsg(null), 160)
  }, [])
  const show = useCallback<ToastCtx>(
    (text, kind = 'ok', action) => {
      window.clearTimeout(timer.current)
      setMsg({ text, kind, action, id: Date.now() })
      // An Undo needs time to be read and reached.
      timer.current = window.setTimeout(hide, action ? 6000 : 2600)
    },
    [hide],
  )
  return (
    <ToastContext.Provider value={show}>
      {children}
      {msg ? (
        <div key={msg.id} className={`toast ${msg.kind === 'err' ? 'err' : ''} ${msg.leaving ? 'leaving' : ''}`} role="status">
          {msg.kind === 'ok' ? <Check size={16} /> : <X size={16} />}
          <span className="grow">{msg.text}</span>
          {msg.action ? (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                msg.action?.run()
                hide()
              }}
            >
              {msg.action.label}
            </button>
          ) : null}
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

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" className="switch" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} title={disabled ? "View only: your access can't change this" : undefined} onClick={() => onChange(!checked)} />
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

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} disabled={o.disabled} title={o.title} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------- edit view ----------

const DrawerClose = createContext<() => void>(() => {})
/** What the save bar needs from the editor around it: unsaved changes and the status line. */
const DrawerInfo = createContext<{ unsaved: boolean; status: ReactNode }>({ unsaved: false, status: null })

/** Cancel button for an editor. It asks before throwing away unsaved changes. */
export function DrawerCancel({ label = 'Cancel' }: { label?: string }) {
  const close = useContext(DrawerClose)
  return (
    <button type="button" className="btn outline cancel-btn" onClick={close}>
      {label}
    </button>
  )
}

export type Pager = { index: number; total: number; onGo: (step: -1 | 1) => void }

/**
 * Full-page edit view, the standard CMS pattern (Strapi, Payload, Shopify):
 * the top bar's breadcrumb ends in the item, the page head holds the title and
 * actions, fields sit on the left and status/details in a right-hand sidebar.
 */
export function Drawer({
  title,
  onClose,
  children,
  footer,
  readOnly,
  dirty,
  onSave,
  aside,
  pager,
  error,
  status,
  live,
  ident,
  crumb,
}: {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** View-only roles: fields can't be changed and Save/Delete are replaced by Close. */
  readOnly?: boolean
  /** Unsaved changes: closing asks first. */
  dirty?: boolean
  /** Ctrl/Cmd + S runs this (pass undefined while saving isn't allowed). */
  onSave?: () => void
  /** Right-hand sidebar: status, publishing, details. */
  aside?: ReactNode
  /** Previous / next record in the list the editor was opened from. Alt+↑ / Alt+↓. */
  pager?: Pager
  /** Why saving failed or what's missing, shown in the action bar. */
  error?: string | null
  /** A short note for the action bar when nothing is wrong, e.g. 'Saved'. */
  status?: ReactNode
  /** Live / Draft tag next to the title (leave out for items that are never published). */
  live?: boolean
  /** The item's ID or slug, shown next to the title with a copy button. */
  ident?: string
  /** A breadcrumb level between the page and the item; clicking it leaves the editor (asking first if unsaved). */
  crumb?: { label: string; go: () => void }
}) {
  const { pathname } = useLocation()
  const parent = matchRoute(pathname)
  const setBar = useContext(EditorBar)
  // What to do once unsaved changes are discarded (close, or move to another record).
  const [asking, setAsking] = useState<null | (() => void)>(null)
  const panel = useRef<HTMLElement>(null)
  const guard = useRef({ dirty: false, onSave, onClose, asking: !!asking, pager })
  useEffect(() => {
    guard.current = { dirty: !!dirty && !readOnly, onSave: readOnly ? undefined : onSave, onClose, asking: !!asking, pager }
  })
  const leave = useCallback((then: () => void) => (guard.current.dirty ? setAsking(() => then) : then()), [])
  const close = useCallback(() => leave(() => guard.current.onClose()), [leave])
  const go = useCallback(
    (step: -1 | 1) => {
      const p = guard.current.pager
      if (!p) return
      const to = p.index + step
      if (to >= 0 && to < p.total) leave(() => p.onGo(step))
    },
    [leave],
  )
  const unsaved = !!dirty && !readOnly
  // A title cleared while editing still needs a heading and a breadcrumb.
  const heading = typeof title === 'string' && !title.trim() ? 'Untitled' : title

  // Put this item at the end of the top bar's breadcrumb while it's open.
  const crumbLabel = crumb?.label
  const crumbGo = useRef(crumb?.go)
  useEffect(() => {
    crumbGo.current = crumb?.go
  })
  useEffect(() => {
    setBar({ title: heading, dirty: unsaved, back: close, crumb: crumbLabel ? { label: crumbLabel, go: () => leave(() => crumbGo.current?.()) } : undefined })
  }, [setBar, heading, unsaved, close, crumbLabel, leave])
  useEffect(() => () => setBar(null), [setBar])

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    // Start in the first field so editors can type straight away.
    const fields = panel.current?.querySelectorAll<HTMLElement>('.drawer-body input:not([type=radio]):not([type=checkbox]):not([type=file]):not([readonly]), .drawer-body textarea, .drawer-body select')
    const first = [...(fields ?? [])].find((n) => n.offsetParent !== null)
    ;(readOnly || !first ? panel.current : first)?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (guard.current.asking || document.querySelector('.dialog, .cmd')) return
      if (e.key === 'Escape') close()
      else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault()
        go(e.key === 'ArrowUp' ? -1 : 1)
      }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        guard.current.onSave?.()
      }
    }
    // Leaving the page (refresh, close tab) with unsaved changes asks too.
    const onUnload = (e: BeforeUnloadEvent) => guard.current.dirty && e.preventDefault()
    window.addEventListener('keydown', onKey)
    window.addEventListener('beforeunload', onUnload)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('beforeunload', onUnload)
      document.body.style.overflow = prev
      if (back?.isConnected) back.focus({ preventScroll: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const actions = readOnly ? <DrawerCancel label="Close" /> : footer
  const statusLine = error ? (
    <span className="bar-error">{error}</span>
  ) : unsaved ? (
    <span className="bar-unsaved">Unsaved changes</span>
  ) : status ? (
    <span className="muted bar-saved">{status}</span>
  ) : null
  return (
    <DrawerClose.Provider value={close}>
      <DrawerInfo.Provider value={{ unsaved, status: statusLine }}>
      <section ref={panel} tabIndex={-1} className="editor" aria-label={typeof heading === 'string' ? heading : 'Editor'}>
        <header className="editor-head">
          <button className="icon-btn" onClick={close} aria-label={`Back to ${parent?.label ?? 'list'}`} title={`Back to ${parent?.label ?? 'list'} (Esc)`}>
            <ArrowLeft size={18} />
          </button>
          <div className="editor-title-row grow">
            <h1 className="editor-title truncate">{heading}</h1>
            {live !== undefined ? <Status live={live} /> : null}
            {ident ? <IdChip value={ident} /> : null}
          </div>
          {pager && pager.total > 1 ? (
            <div className="pager" role="group" aria-label="Move through the list">
              <button type="button" className="icon-btn" disabled={pager.index <= 0} onClick={() => go(-1)} aria-label="Previous" title="Previous (Alt+↑)">
                <ChevronUp size={17} />
              </button>
              <span className="small muted num">
                {pager.index + 1} of {pager.total}
              </span>
              <button type="button" className="icon-btn" disabled={pager.index >= pager.total - 1} onClick={() => go(1)} aria-label="Next" title="Next (Alt+↓)">
                <ChevronDown size={17} />
              </button>
            </div>
          ) : null}
        </header>
        <div className={`editor-body ${aside ? 'has-aside' : ''}`}>
          <div className={`editor-main card card-pad drawer-body ${readOnly ? 'ro' : ''}`} onBeforeInputCapture={readOnly ? (e) => e.preventDefault() : undefined}>
            {readOnly ? <div className="ro-note">View only · your role can't change this</div> : null}
            {children}
          </div>
          {aside ? <aside className={`editor-aside ${readOnly ? 'ro' : ''}`}>{aside}</aside> : null}
        </div>
        <footer className={`editor-bar ${aside ? 'has-aside' : ''}`}>
          <div className="editor-bar-in">
            <div className="editor-bar-status" role="status" aria-live="polite">
              {statusLine}
            </div>
            <div className="editor-actions">{actions}</div>
          </div>
        </footer>
      </section>
      {asking ? (
        <Confirm
          title="Discard your changes?"
          text="You have edits that aren't saved yet."
          action="Discard"
          cancel="Keep editing"
          onYes={() => {
            const then = asking
            setAsking(null)
            then()
          }}
          onNo={() => setAsking(null)}
        />
      ) : null}
      </DrawerInfo.Provider>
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

/** The item's ID with a copy button, next to an editor's title. */
export function IdChip({ value }: { value: string }) {
  const toast = useContext(ToastContext)
  return (
    <span className="id-chip">
      <span className="mono truncate">{value}</span>
      <button
        type="button"
        aria-label="Copy ID"
        title="Copy ID"
        onClick={() => {
          navigator.clipboard?.writeText(value).then(() => toast('ID copied'), () => toast('Couldn’t copy. Select the ID and copy it.', 'err'))
        }}
      >
        <Copy size={13} />
      </button>
    </span>
  )
}

/**
 * The "Status" box in an editor's sidebar: whether learners can see this item, and its details.
 * Publishing itself is the Publish button in the save bar, next to Save.
 */
export function PublishPanel({ live, meta, liveText, draftText }: { live: boolean; meta?: { label: string; value: ReactNode }[]; liveText?: string; draftText?: string }) {
  return (
    <>
      <div className="card panel">
        <div className="panel-head">
          <h3>Status</h3>
          <Status live={live} />
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          {live ? liveText ?? 'Learners can see this in the app.' : draftText ?? 'Only your team can see this. Use Publish in the bar below to show it to learners.'}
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

/**
 * Count tiles at the top of a content list.
 * Total / Live / Draft are buttons that filter the list; `extra` tiles show
 * totals that don't filter (likes, attempts, learners).
 */
export function StatusTiles<T extends { is_published?: boolean }>({
  items,
  value,
  onChange,
  extra = [],
}: {
  items: T[]
  value: StatusFilter
  onChange: (v: StatusFilter) => void
  /** More tiles after the status ones. With `onClick` a tile is a filter button too (`pressed` shows it is on). */
  extra?: { label: string; value: ReactNode; title?: string; onClick?: () => void; pressed?: boolean; tone?: 'must' }[]
}) {
  const live = items.filter((x) => x.is_published).length
  const tiles: [StatusFilter, string, number, typeof Eye][] = [
    ['all', 'Total', items.length, Layers],
    ['live', 'Published', live, Eye],
    ['draft', 'Hidden', items.length - live, EyeOff],
  ]
  return (
    <div className="tiles" role="group" aria-label="Filter by status">
      {tiles.map(([k, label, n, Icon]) => (
        <button key={k} type="button" className={`tile tile-${k}`} aria-pressed={value === k} onClick={() => onChange(value === k && k !== 'all' ? 'all' : k)}>
          <span className="tile-icon" aria-hidden>
            <Icon size={16} />
          </span>
          <span className="tile-text">
            <span className="tile-label">{label}</span>
            <span className="tile-value num">{n}</span>
          </span>
        </button>
      ))}
      {extra.map((t) =>
        t.onClick ? (
          <button key={t.label} type="button" className={`tile${t.tone ? ` tile-${t.tone}` : ''}`} title={t.title} aria-pressed={!!t.pressed} onClick={t.onClick}>
            <span className="tile-text">
              <span className="tile-label">{t.label}</span>
              <span className="tile-value num">{t.value}</span>
            </span>
          </button>
        ) : (
          <div key={t.label} className="tile static" title={t.title}>
            <span className="tile-label">{t.label}</span>
            <span className="tile-value num">{t.value}</span>
          </div>
        ),
      )}
    </div>
  )
}

/** A titled block inside an editor. */
export function FormSection({ title, desc, children, action }: { title: string; desc?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="fsec" aria-label={title}>
      <div className="fsec-head row" style={{ alignItems: 'flex-start', gap: 12 }}>
        <div className="grow">
          <h2>{title}</h2>
          {desc ? <p>{desc}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export type PublishControl = {
  live: boolean
  onChange: (v: boolean) => void
  /** Words for items that aren't "published", e.g. ['Turn on', 'Turn off']. */
  labels?: [string, string]
}

/**
 * The editor's save bar, the same on every content item:
 * Cancel and Discard on the left; Save, Save & close and Publish on the right.
 * Delete isn't here: it lives in the list's row menu, where it first checks what uses the item.
 * A new item reads Create / Create & close.
 */
export function SaveButtons({
  isNew,
  busy,
  canSave,
  onSave,
  noun,
  onDiscard,
  publish,
}: {
  isNew: boolean
  busy: boolean
  canSave: boolean
  onSave: (close: boolean) => void
  noun: string
  /** Put the form back as it was last saved. Shown only while there are unsaved changes. */
  onDiscard?: () => void
  publish?: PublishControl
}) {
  const { unsaved, status } = useContext(DrawerInfo)
  const [on, off] = publish?.labels ?? ['Publish', 'Unpublish']
  const live = !!publish?.live
  // Save leads when the item is live (or can't be published); Publish leads while it's a draft.
  const savePrimary = isNew || !publish || live
  return (
    <>
      <div className="bar-left">
        <DrawerCancel />
        {unsaved && onDiscard && !isNew ? (
          <button type="button" className="btn ghost discard-btn" onClick={onDiscard}>
            <RotateCcw size={15} /> Discard changes
          </button>
        ) : null}
      </div>
      <div className="bar-right">
        <span className="bar-status" role="status" aria-live="polite">
          {status}
        </span>
        {unsaved ? (
          <span className="bar-hint hide-sm">
            <kbd>Ctrl</kbd> <kbd>S</kbd>
          </span>
        ) : null}
        {isNew ? (
          <>
            <button className="btn outline" onClick={() => onSave(true)} disabled={!canSave}>
              Create &amp; close
            </button>
            <button className="btn" onClick={() => onSave(false)} disabled={!canSave}>
              {busy ? 'Creating…' : `Create ${noun}`}
            </button>
          </>
        ) : (
          <>
            <button className={`btn ${savePrimary ? '' : 'outline'}`} onClick={() => onSave(false)} disabled={!canSave || !unsaved}>
              {busy ? 'Saving…' : 'Save'}
            </button>
            <button className="btn outline hide-xs" onClick={() => onSave(true)} disabled={unsaved && !canSave}>
              {unsaved ? 'Save & close' : 'Close'}
            </button>
            {publish ? (
              <>
                <span className="bar-sep" aria-hidden />
                {live ? (
                  <button className="btn outline" onClick={() => publish.onChange(false)} disabled={busy || (unsaved && !canSave)} title={`Hide it from learners${unsaved ? ' and save your changes' : ''}`}>
                    <EyeOff size={15} /> {unsaved ? `Save & ${off.toLowerCase()}` : off}
                  </button>
                ) : (
                  <button className="btn publish-btn" onClick={() => publish.onChange(true)} disabled={busy || (unsaved && !canSave)} title={`Show it to learners${unsaved ? ' and save your changes' : ''}`}>
                    <Eye size={15} /> {unsaved ? `Save & ${on.toLowerCase()}` : on}
                  </button>
                )}
              </>
            ) : null}
          </>
        )}
      </div>
    </>
  )
}
