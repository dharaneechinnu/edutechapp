import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { Area } from '../session/useSession'

/** Work waiting on the team: shown on the dashboard and as counts in the sidebar. */
export type Attention = { to: string; label: string; hint: string; count: number }

type Check = { area: Area; to: string; label: string; hint: string; count: () => Promise<number> }

const drafts = (path: string) => () => api<{ is_published?: boolean }[]>(path).then((xs) => xs.filter((x) => !x.is_published).length)

const CHECKS: Check[] = [
  {
    area: 'content',
    to: '/certificates',
    label: 'Certificates to review',
    hint: 'Learners finished a course and are waiting for you to release their certificate.',
    count: () => api<{ count: number }>('/cms/certificates/?status=pending&page_size=1').then((p) => p.count),
  },
  { area: 'content', to: '/courses', label: 'Draft courses', hint: 'Not in the app yet. Open one and turn on Show in app when it is ready.', count: drafts('/cms/courses/') },
  { area: 'content', to: '/reels', label: 'Draft reels', hint: 'Hidden from the Reels feed until they are published.', count: drafts('/cms/reels/') },
  { area: 'content', to: '/activities', label: 'Draft activities', hint: 'Practice that learners cannot see yet.', count: drafts('/cms/exercises/') },
]

/**
 * Counts of waiting work the signed-in role can act on.
 * `key` decides when to count again: include the role, and the path to refresh on navigation.
 */
export function useAttention(can: (a: Area, write?: boolean) => boolean, key: string, only?: string[]) {
  const [items, setItems] = useState<Attention[] | null>(null)
  useEffect(() => {
    let live = true
    // `only` limits the checks (by page), e.g. the sidebar badge needs just the review count.
    const mine = CHECKS.filter((c) => can(c.area, true) && (!only || only.includes(c.to)))
    Promise.all(mine.map((c) => c.count().catch(() => 0))).then((counts) => {
      if (live) setItems(mine.map((c, i) => ({ to: c.to, label: c.label, hint: c.hint, count: counts[i] })))
    })
    return () => {
      live = false
    }
    // `can` is rebuilt on every render; the role is part of `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return items
}
