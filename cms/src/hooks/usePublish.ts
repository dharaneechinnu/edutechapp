import { useCallback, useEffect, useRef } from 'react'

/**
 * Publish from the save bar: set the item's live state, then save it as it now stands.
 * `save` runs on the next render, so it sees the changed state like any other edit.
 */
export function usePublish(live: boolean, setLive: (v: boolean) => void, save: (close: boolean) => void) {
  const want = useRef<boolean | null>(null)
  useEffect(() => {
    if (want.current !== null && live === want.current) {
      want.current = null
      save(false)
    }
  })
  return useCallback(
    (v: boolean) => {
      want.current = v
      setLive(v)
    },
    [setLive],
  )
}
