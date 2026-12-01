import { useState } from 'react'

/** True once `value` differs from what it was on the first render (used for "unsaved changes"). */
export function useDirty(value: unknown) {
  const [start] = useState(() => JSON.stringify(value))
  return JSON.stringify(value) !== start
}
