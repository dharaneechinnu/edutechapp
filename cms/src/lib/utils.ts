import type { KeyboardEvent } from 'react'
export function move<T>(list: T[], i: number, d: number): T[] {
  const j = i + d
  if (j < 0 || j >= list.length) return list
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

/** Slug from a title: "Big-O cheat sheet" → "big-o-cheat-sheet". */
export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)

export const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '—')

/** Props that make a table row open its editor by click or keyboard (Enter / Space). */
export function openRow(open: () => void) {
  return {
    className: 'click',
    tabIndex: 0,
    onClick: open,
    onKeyDown: (e: KeyboardEvent) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
        e.preventDefault()
        open()
      }
    },
  }
}

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`

export type StatusFilter = 'all' | 'live' | 'draft'

export function byStatus<T extends { is_published?: boolean }>(items: T[], f: StatusFilter): T[] {
  return f === 'all' ? items : items.filter((x) => (f === 'live' ? x.is_published : !x.is_published))
}

/** Copy a link to a CMS page, saying whether it worked. */
export function copyLink(path: string, toast: (msg: string, kind?: 'ok' | 'err') => void) {
  const url = `${window.location.origin}${path}`
  navigator.clipboard?.writeText(url).then(
    () => toast('Link copied'),
    () => toast('Couldn’t copy the link', 'err'),
  )
}
