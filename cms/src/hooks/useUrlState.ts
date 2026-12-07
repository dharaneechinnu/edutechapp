import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * A list filter kept in the URL (?status=live&q=loops).
 * With it, a reload, the back button or a shared link keeps the view.
 * The default value is left out of the URL so plain links stay clean.
 */
export function useUrlState<T extends string>(key: string, fallback: T): [T, (v: T) => void] {
  const [params, setParams] = useSearchParams()
  const value = (params.get(key) as T | null) ?? fallback
  const set = useCallback(
    (v: T) => {
      setParams(
        (p) => {
          const next = new URLSearchParams(p)
          if (v === fallback || v === '') next.delete(key)
          else next.set(key, v)
          return next
        },
        { replace: true },
      )
    },
    [key, fallback, setParams],
  )
  return [value, set]
}
