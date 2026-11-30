import { createContext, useContext } from 'react'

export type ToastCtx = (msg: string, kind?: 'ok' | 'err') => void
export const ToastContext = createContext<ToastCtx>(() => {})
export const useToast = () => useContext(ToastContext)
