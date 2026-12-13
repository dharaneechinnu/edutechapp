import { useEffect, useMemo } from 'react'
import { CONTENT_CHANGED, type QualityIssue, type QualityKind, type QualityReport } from '../api/client'
import { useData } from './useData'

/**
 * The content quality report: what each course, section, activity or reel still needs.
 * Reloads by itself after any save or delete in the CMS, so a fixed problem disappears straight away.
 */
export function useQuality(course?: string) {
  const { data, reload } = useData<QualityReport>(`/cms/quality/${course ? `?course=${encodeURIComponent(course)}` : ''}`)
  useEffect(() => {
    window.addEventListener(CONTENT_CHANGED, reload)
    return () => window.removeEventListener(CONTENT_CHANGED, reload)
  }, [reload])
  const byItem = useMemo(() => {
    const m = new Map<string, QualityIssue[]>()
    for (const i of data?.items ?? []) {
      const k = `${i.kind}:${i.id}`
      m.set(k, [...(m.get(k) ?? []), i])
    }
    // Must-fix problems first.
    for (const list of m.values()) list.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'must' ? -1 : 1))
    return m
  }, [data])
  // Per kind, the ids with at least one must-fix problem (for "Needs fixing" filters).
  const mustIds = useMemo(() => {
    const m: Record<QualityKind, Set<number>> = { course: new Set(), section: new Set(), activity: new Set(), reel: new Set() }
    for (const i of data?.items ?? []) if (i.severity === 'must') m[i.kind].add(i.id)
    return m
  }, [data])
  return {
    report: data,
    mustIds,
    issues: (kind: QualityKind, id?: number | null) => (id ? byItem.get(`${kind}:${id}`) ?? [] : []),
    /** How many items of this kind have at least one must-fix problem. */
    mustCount: (kind: QualityKind) => data?.summary[kind]?.must ?? null,
  }
}

/** What useQuality returns, for passing to a form. */
export type Quality = ReturnType<typeof useQuality>

const EDITOR: Record<QualityKind, string> = { course: '/courses', section: '/sections', activity: '/activities', reel: '/reels' }

/** The editor link for the item a problem is about. */
export const fixLink = (i: QualityIssue) => `${EDITOR[i.kind]}/${i.uid}/edit`
