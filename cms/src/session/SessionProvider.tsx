import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, type Me } from '../api/client'
import { SessionContext, type Area } from './useSession'

export function SessionProvider({ children, loading, error }: { children: (me: Me) => ReactNode; loading: ReactNode; error: (msg: string) => ReactNode }) {
  const [me, setMe] = useState<Me | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    api<Me>('/cms/me/')
      .then((m) => live && setMe(m))
      .catch((e: Error) => live && setErr(e.message))
    return () => {
      live = false
    }
  }, [tick])
  const reload = useCallback(() => setTick((t) => t + 1), [])
  if (err) return <>{error(err)}</>
  if (!me) return <>{loading}</>
  const can = (area: Area, write = false) => !!me.areas[area]?.[write ? 'write' : 'read']
  return <SessionContext.Provider value={{ me, reload, can }}>{children(me)}</SessionContext.Provider>
}
