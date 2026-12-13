import { createContext, useContext } from 'react'

/** A button inside the toast, e.g. Undo after publishing from the list. */
export type ToastAction = { label: string; run: () => void }
export type ToastCtx = (msg: string, kind?: 'ok' | 'err', action?: ToastAction) => void
export const ToastContext = createContext<ToastCtx>(() => {})
export const useToast = () => useContext(ToastContext)
