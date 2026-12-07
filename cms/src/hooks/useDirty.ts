import { useState } from 'react'

/** True once `value` differs from what it was on the first render (used for "unsaved changes"). */
export function useDirty(value: unknown) {
  const [start] = useState(() => JSON.stringify(value))
  return JSON.stringify(value) !== start
}

/**
 * Like useDirty, but the form can mark itself clean after "Save" keeps the editor open.
 * The saved value becomes the new baseline.
 */
export function useDirtyState(value: unknown) {
  const [start, setStart] = useState(() => JSON.stringify(value))
  const now = JSON.stringify(value)
  return { dirty: now !== start, markClean: (v: unknown = value) => setStart(JSON.stringify(v)) }
}
