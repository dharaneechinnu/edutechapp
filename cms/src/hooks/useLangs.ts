import { useMemo } from 'react'
import type { Language } from '../api/client'
import { useData } from './useData'

/** The active languages as {code, name}, English first. Used by every custom bundle editor. */
export function useLangs() {
  const { data } = useData<Language[]>('/cms/languages/')
  return useMemo(() => {
    const list = (data ?? []).filter((l) => l.is_active).map((l) => ({ code: l.code, name: l.name }))
    const en = list.find((l) => l.code === 'en') ?? { code: 'en', name: 'English' }
    return [en, ...list.filter((l) => l.code !== 'en')]
  }, [data])
}
