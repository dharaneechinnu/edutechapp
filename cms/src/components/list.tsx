import { AlertTriangle, Eye, EyeOff, MoreHorizontal, Trash2, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Selection } from '../hooks/useListActions'
import { createPortal } from 'react-dom'
import { api } from '../api/client'
import { useToast } from '../lib/toast'
import { plural } from '../lib/utils'

/** The tick box in a table's header: ticks every row shown. */
export function SelectAllCell<K extends string | number>({ sel }: { sel: Selection<K> }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = sel.some
  }, [sel.some])
  return (
    <th className="pick-cell">
      <input ref={ref} type="checkbox" className="pick" checked={sel.all} onChange={sel.toggleAll} aria-label="Select all shown" />
    </th>
  )
}

/** The tick box at the start of a row. Clicking it doesn't open the row. */
export function SelectCell<K extends string | number>({ sel, id, label }: { sel: Selection<K>; id: K; label: string }) {
  return (
    <td className="pick-cell" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <input type="checkbox" className="pick" checked={sel.has(id)} onChange={() => sel.toggle(id)} aria-label={`Select ${label}`} />
    </td>
  )
}

// ---------- row menu ----------

export type MenuItem = { label: string; icon?: LucideIcon; onClick: () => void; danger?: boolean; disabled?: boolean; title?: string } | 'sep'

/**
 * The ⋯ button at the end of a row and its menu (Edit, Duplicate, Publish, Delete…).
 * The menu is placed against the window so a table's scroll box never cuts it off.
 */
export function RowMenu({ items, label }: { items: MenuItem[]; label: string }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; right: number; up: boolean } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const up = r.bottom + 260 > window.innerHeight && r.top > 260
    setPos({ top: up ? r.top - 6 : r.bottom + 6, right: window.innerWidth - r.right, up })
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    place()
    menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }, [open, place])

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (e.target instanceof Node && (menu.current?.contains(e.target) || btn.current?.contains(e.target))) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
        btn.current?.focus()
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const all = [...(menu.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])]
        const at = all.indexOf(document.activeElement as HTMLButtonElement)
        all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus()
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, place])

  return (
    <td className="menu-cell" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key !== 'Tab' && e.stopPropagation()}>
      <button ref={btn} type="button" className="icon-btn row-menu-btn" aria-haspopup="menu" aria-expanded={open} aria-label={`Actions for ${label}`} onClick={() => setOpen((v) => !v)}>
        <MoreHorizontal size={17} />
      </button>
      {open && pos
        ? createPortal(
            <div ref={menu} className={`menu row-menu ${pos.up ? 'up' : ''}`} role="menu" aria-label={`Actions for ${label}`} style={{ top: pos.top, right: pos.right }}>
              {items.map((it, i) =>
                it === 'sep' ? (
                  <div key={i} className="menu-sep" role="separator" />
                ) : (
                  <button
                    key={it.label}
                    type="button"
                    role="menuitem"
                    className={`menu-item ${it.danger ? 'danger' : ''}`}
                    disabled={it.disabled}
                    title={it.title}
                    onClick={() => {
                      setOpen(false)
                      it.onClick()
                    }}
                  >
                    {it.icon ? <it.icon size={15} /> : null}
                    {it.label}
                  </button>
                ),
              )}
            </div>,
            document.body,
          )
        : null}
    </td>
  )
}

// ---------- bulk bar ----------

/** Shown while rows are ticked: what to do with all of them at once. */
export function BulkBar({ count, noun, onPublish, onDelete, onClear, busy, children }: { count: number; noun: [string, string]; onPublish?: (live: boolean) => void; onDelete?: () => void; onClear: () => void; busy?: boolean; children?: ReactNode }) {
  if (!count) return null
  return (
    <div className="bulk-bar" role="region" aria-label="Selected rows">
      <span className="bulk-count">
        <b className="num">{count}</b> {count === 1 ? noun[0] : noun[1]} selected
      </span>
      <div className="bulk-actions">
        {children}
        {onPublish ? (
          <>
            <button type="button" className="btn outline sm" disabled={busy} onClick={() => onPublish(true)}>
              <Eye size={14} /> Publish
            </button>
            <button type="button" className="btn outline sm" disabled={busy} onClick={() => onPublish(false)}>
              <EyeOff size={14} /> Unpublish
            </button>
          </>
        ) : null}
        {onDelete ? (
          <button type="button" className="btn outline sm danger-text" disabled={busy} onClick={onDelete}>
            <Trash2 size={14} /> Delete
          </button>
        ) : null}
        <button type="button" className="icon-btn" onClick={onClear} aria-label="Clear selection" title="Clear selection">
          <X size={16} />
        </button>
      </div>
    </div>
  )
}

// ---------- delete, after checking what uses it ----------

type Impact = { name: string; blocked: boolean; lines: string[] }

/**
 * Delete one or more items from a list. First asks the server what each one is used by
 * (/cms/usage/<kind>/<id>/) and says it: what goes with it, or what stops it.
 * Blocked items are left out; if every one is blocked, there's nothing to confirm.
 */
export function DeleteDialog<K extends string | number>({
  kind,
  ids,
  noun,
  path,
  usageId,
  onClose,
  onDeleted,
}: {
  /** The usage kind: course, section, exercise, video, note, reel, custom-bundle, notification, message, cohort. */
  kind: string
  ids: K[]
  noun: [string, string]
  /** The item's CMS address to DELETE. */
  path: (id: K) => string
  /** The numeric id the usage check takes, when rows are keyed by slug. */
  usageId?: (id: K) => number | undefined
  onClose: () => void
  onDeleted: (ids: K[]) => void
}) {
  const toast = useToast()
  const [impact, setImpact] = useState<Map<K, Impact | Error> | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    Promise.allSettled(ids.map((id) => api<Impact>(`/cms/usage/${kind}/${usageId ? usageId(id) : id}/`))).then((res) => {
      if (!live) return
      setImpact(new Map(ids.map((id, i) => [id, res[i].status === 'fulfilled' ? (res[i] as PromiseFulfilledResult<Impact>).value : ((res[i] as PromiseRejectedResult).reason as Error)])))
    })
    return () => {
      live = false
    }
  }, [ids, kind, usageId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, busy])

  const entries = useMemo(() => (impact ? [...impact.entries()] : []), [impact])
  const ok = entries.filter(([, v]) => !(v instanceof Error) && !v.blocked).map(([k]) => k)
  const blocked = entries.filter(([, v]) => !(v instanceof Error) && v.blocked)
  const failed = entries.filter(([, v]) => v instanceof Error)
  const one = ids.length === 1
  const first = entries[0]?.[1]
  const firstName = first && !(first instanceof Error) ? first.name : noun[0]
  const title = !impact ? `Delete ${one ? `this ${noun[0]}` : plural(ids.length, noun[0], noun[1])}?` : one ? (blocked.length ? `Can't delete “${firstName}” yet` : `Delete “${firstName}”?`) : ok.length ? `Delete ${plural(ok.length, noun[0], noun[1])}?` : `Can't delete these yet`

  const remove = async () => {
    setBusy(true)
    const res = await Promise.allSettled(ok.map((id) => api(path(id), { method: 'DELETE' })))
    setBusy(false)
    const gone = ok.filter((_, i) => res[i].status === 'fulfilled')
    const errs = res.filter((r) => r.status === 'rejected') as PromiseRejectedResult[]
    onDeleted(gone)
    if (errs.length) toast(`${gone.length ? `Deleted ${gone.length}. ` : ''}${(errs[0].reason as Error).message}`, 'err')
    else toast(one ? `Deleted ${firstName}` : `Deleted ${plural(gone.length, noun[0], noun[1])}`)
    onClose()
  }

  return createPortal(
    <>
      <div className="overlay" style={{ zIndex: 42 }} onClick={() => !busy && onClose()} />
      <div className="dialog delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="del-title" aria-busy={!impact} style={{ zIndex: 43 }}>
        <h2 id="del-title">{title}</h2>
        {!impact ? (
          <div className="impact" aria-label="Checking what uses it">
            <div className="skeleton-line" style={{ width: '80%' }} />
            <div className="skeleton-line" style={{ width: '55%' }} />
          </div>
        ) : (
          <>
            {entries.some(([, v]) => !(v instanceof Error) && v.lines.length) ? (
              <div className="impact">
                {entries.map(([k, v]) =>
                  v instanceof Error || !v.lines.length ? null : (
                    <div key={String(k)} className={`impact-item ${v.blocked ? 'blocked' : ''}`}>
                      {!one ? <b>{v.name}</b> : null}
                      {v.blocked ? <AlertTriangle size={15} aria-hidden className="impact-icon" /> : null}
                      <ul>
                        {v.lines.map((l) => (
                          <li key={l}>{l}</li>
                        ))}
                      </ul>
                    </div>
                  ),
                )}
              </div>
            ) : null}
            {failed.length ? <div className="error-box">{plural(failed.length, noun[0], noun[1])} couldn't be checked: {(failed[0][1] as Error).message}</div> : null}
            {ok.length ? (
              <p className="muted" style={{ margin: 0 }}>
                {blocked.length ? `${plural(blocked.length, noun[0], noun[1])} can't go yet and will be left. ` : ''}This can't be undone.
              </p>
            ) : null}
          </>
        )}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
          <button className="btn outline" onClick={onClose} disabled={busy} autoFocus={!ok.length}>
            {impact && !ok.length ? 'Close' : 'Cancel'}
          </button>
          {impact && ok.length ? (
            <button className="btn danger" onClick={remove} disabled={busy} autoFocus>
              <Trash2 size={15} /> {busy ? 'Deleting…' : one ? `Delete ${noun[0]}` : `Delete ${ok.length}`}
            </button>
          ) : null}
        </div>
      </div>
    </>,
    document.body,
  )
}

