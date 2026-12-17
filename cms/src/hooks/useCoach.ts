import { useEffect, useState } from 'react'
import { api, type CoachForm, type CoachResult } from '../api/client'

const WAIT_MS = 800

/**
 * Advice on a form while it is being filled in: what is missing, what looks like noise, what to connect it to.
 * Asks the server after the editor stops typing for a moment. Returns null until the first answer, and when the
 * `form_coach` flag is off, so the editor shows nothing. A failed call is quietly ignored: the coach is a help,
 * never a blocker.
 */
export function useCoach(form: CoachForm, draft: object, uid?: string | null): CoachResult | null {
  const [result, setResult] = useState<CoachResult | null>(null)
  const key = JSON.stringify(draft)
  useEffect(() => {
    const timer = setTimeout(() => {
      api<CoachResult>('/cms/coach/check/', { method: 'POST', body: { type: form, draft: JSON.parse(key), ...(uid ? { uid } : {}) } })
        .then((r) => setResult(r.enabled ? r : null))
        .catch(() => setResult(null))
    }, WAIT_MS)
    return () => clearTimeout(timer)
  }, [form, key, uid])
  return result
}
