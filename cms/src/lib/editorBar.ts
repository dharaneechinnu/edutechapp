import { createContext, type ReactNode } from 'react'

/** The item being edited, shown at the end of the top bar's breadcrumb. */
export type OpenEditor = {
  title: ReactNode
  /** A level between the page and the item, e.g. "Quiz" under Activities. */
  crumb?: { label: string; go: () => void }
  dirty: boolean
  /** Close the editor (asks first when there are unsaved changes). */
  back: () => void
}

export const EditorBar = createContext<(e: OpenEditor | null) => void>(() => {})
