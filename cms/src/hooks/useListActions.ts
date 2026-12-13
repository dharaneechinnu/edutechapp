import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { useToast } from '../lib/toast'
import { plural } from '../lib/utils'

/** Ticked rows in a list. Rows that leave the list (filtered out, deleted) drop out of the selection. */
export function useSelection<K extends string | number>(visible: K[]) {
  const [ticked, setTicked] = useState<Set<K>>(() => new Set())
  // Only rows still shown count, so a filter or a delete can't leave hidden rows ticked.
  const picked = useMemo(() => new Set(visible.filter((k) => ticked.has(k))), [visible, ticked])
  const toggle = useCallback(
    (k: K) =>
      setTicked((p) => {
        const n = new Set(p)
        if (n.has(k)) n.delete(k)
        else n.add(k)
        return n
      }),
    [],
  )
  const all = visible.length > 0 && picked.size === visible.length
  const some = !all && picked.size > 0
  return {
    has: (k: K) => picked.has(k),
    toggle,
    all,
    some,
    toggleAll: () => setTicked(all ? new Set() : new Set(visible)),
    clear: () => setTicked(new Set()),
    ids: [...picked],
    count: picked.size,
  }
}
export type Selection<K extends string | number> = ReturnType<typeof useSelection<K>>

// ---------- publish from the list, with Undo ----------

/**
 * Publish or unpublish rows straight from the list, then offer Undo in the toast.
 * `path(id)` is the item's CMS address; the change is a PATCH of `field` (is_published by default).
 */
export function usePublishRows<K extends string | number>(path: (id: K) => string, reload: () => void, field = 'is_published') {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = useCallback(
    async (rows: { id: K; live: boolean }[], live: boolean, words: [string, string] = ['Published', 'Unpublished']) => {
      const change = rows.filter((r) => r.live !== live)
      if (!change.length) {
        toast(`Already ${live ? words[0].toLowerCase() : words[1].toLowerCase()}`)
        return
      }
      setBusy(true)
      const patch = (ids: K[], v: boolean) => Promise.allSettled(ids.map((id) => api(path(id), { method: 'PATCH', body: { [field]: v } })))
      const res = await patch(change.map((r) => r.id), live)
      setBusy(false)
      reload()
      const failed = res.filter((r) => r.status === 'rejected') as PromiseRejectedResult[]
      const done = change.filter((_, i) => res[i].status === 'fulfilled').map((r) => r.id)
      if (failed.length) {
        toast(`${done.length ? `${live ? words[0] : words[1]} ${done.length}. ` : ''}${plural(failed.length, 'item')} couldn't change: ${(failed[0].reason as Error).message}`, 'err')
        return
      }
      toast(`${live ? words[0] : words[1]}${done.length > 1 ? ` ${done.length}` : ''}`, 'ok', {
        label: 'Undo',
        run: () => {
          patch(done, !live).then(reload)
        },
      })
    },
    [path, reload, toast, field],
  )
  return { publish: run, busy }
}

// ---------- the open editor lives in the address ----------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** What the address names: an item's uid, 'new', an old number id (from links made before uids), or null for the list. */
type UrlKey = string | 'new' | number | null

/** /courses → null, /courses/new → 'new', /courses/<uuid>/edit → the uuid, /courses/12/edit → 12 (an old link). */
function keyFromPath(pathname: string, base: string): UrlKey {
  const rest = pathname.slice(base.length).replace(/\/+$/, '')
  if (rest === '/new') return 'new'
  const m = /^\/([^/]+)\/edit$/.exec(rest)
  if (!m) return null
  if (UUID.test(m[1])) return m[1].toLowerCase()
  return /^\d+$/.test(m[1]) ? Number(m[1]) : null
}

/** The uid in an editor address under `base`, if there is one. */
export function uidInPath(pathname: string, base: string) {
  const k = keyFromPath(pathname, base)
  return typeof k === 'string' && k !== 'new' ? k : null
}

/** The address for an editor: /courses/<uid>/edit, /courses/new or /courses, keeping filters such as ?kind=. */
export function editorPath(base: string, key: string | 'new' | null, search = '') {
  return `${key === null ? base : key === 'new' ? `${base}/new` : `${base}/${key}/edit`}${search}`
}

/**
 * Keeps the open editor and the address in step, so every editor has its own link:
 * /activities/<uid>/edit for an item (its permanent uid from the server), /activities/new for a new one.
 * Back closes the editor, a reload reopens it, and old number links (/activities/12/edit, ?open=12) still work.
 *
 * - `current`: the number id of the item open now, 'new', or null for the list.
 * - `open(row)` opens an item, `open(null)` shows the list.
 * - `openNew` starts a new item; leave it out when this person can't create (the address then falls back to the list).
 */
export function useEditorUrl<T extends { id: number; uid: string }>({
  base,
  rows,
  current,
  open,
  openNew,
}: {
  base: string
  rows: T[] | null | undefined
  current: number | 'new' | null | undefined
  open: (row: T | null) => void
  openNew?: () => void
}) {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const fromUrl = keyFromPath(pathname, base)
  // The last value the address and the screen agreed on. Whichever side has moved away from it is the one that changed.
  const agreed = useRef<string | null | undefined>(undefined)
  // True when we added the editor's address to history, so closing can step back instead of adding another entry.
  const pushed = useRef(false)

  useEffect(() => {
    const listPath = editorPath(base, null, search)
    const missing = () => {
      agreed.current = null
      navigate(listPath, { replace: true })
      toast('That item no longer exists, or you can’t see it', 'err')
    }
    // Old links carry a number id (?open=12 or /12/edit): swap it for the uid once the list is here.
    const params = new URLSearchParams(search)
    const legacy = Number(params.get('open')) || (typeof fromUrl === 'number' ? fromUrl : 0)
    if (legacy) {
      if (!rows) return
      const row = rows.find((r) => r.id === legacy)
      params.delete('open')
      const rest = params.toString()
      if (row?.uid) navigate(editorPath(base, row.uid, rest ? `?${rest}` : ''), { replace: true })
      else missing()
      return
    }
    // What the screen shows, as the address would name it. A just-created item waits until the list has it.
    let shown: string | null
    if (current === null || current === undefined || current === 'new') shown = current ?? null
    else {
      const row = rows?.find((r) => r.id === current)
      if (!row?.uid) return // not in the list yet (just created), or a server without uids
      shown = row.uid
    }
    const named = fromUrl as string | null
    if (named === shown) {
      agreed.current = shown
      return
    }
    if (agreed.current === undefined || named !== agreed.current) {
      // The address changed (a link, a reload, Back or Forward): show what it names.
      pushed.current = false
      if (named === null) open(null)
      else if (named === 'new') {
        if (openNew) openNew()
        else navigate(listPath, { replace: true })
      } else {
        if (!rows) return // wait for the list
        const row = rows.find((r) => r.uid === named)
        if (row) open(row)
        else missing()
      }
      return
    }
    // The screen changed (a row opened, Save created an item, Close): write it to the address.
    const from = agreed.current
    agreed.current = shown
    if (shown === null && pushed.current) {
      pushed.current = false
      navigate(-1)
    } else if (from === null && shown !== null) {
      pushed.current = true
      navigate(editorPath(base, shown, search))
    } else {
      // Moving between items (previous / next, new → saved) swaps the entry, so Back still goes to the list.
      navigate(editorPath(base, shown, search), { replace: true })
    }
  }, [base, current, fromUrl, navigate, open, openNew, rows, search, toast])
}
