import { createContext, useContext } from 'react'
import type { Me } from '../api/client'

export type Area = 'dashboard' | 'content' | 'comments' | 'learners' | 'settings' | 'team'
export type Session = { me: Me; reload: () => void; can: (area: Area, write?: boolean) => boolean }

export const SessionContext = createContext<Session | null>(null)

/** Who is signed in and what their role allows. The server enforces the same rules. */
export function useSession(): Session {
  const s = useContext(SessionContext)
  if (!s) throw new Error('useSession outside SessionProvider')
  return s
}

export function useCan(area: Area, write = false) {
  return useSession().can(area, write)
}
