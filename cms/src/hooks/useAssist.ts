import { useState } from 'react'
import { api } from '../api/client'
import type { SuggestionRow } from '../api/client'
import { useData } from './useData'
import { useToast } from '../lib/toast'

/** Whether the AI assistant is on (the `ai_suggestions` flag): its list answers 403 while it is off. */
export function useAssistOn() {
  const { data } = useData<SuggestionRow[]>('/cms/assist/suggestions/?status=pending')
  return data !== null
}

/** Ask for a suggestion about one item. Hidden while the `ai_suggestions` flag is off. */
export function useSuggest(kind: SuggestionRow['kind'], target: string | null) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [current, setCurrent] = useState<SuggestionRow | null>(null)
  const ask = async () => {
    if (!target) return
    setBusy(true)
    try {
      const s = await api<SuggestionRow>('/cms/assist/suggest/', { method: 'POST', body: { kind, target } })
      setCurrent(s)
      if (s.status === 'failed') toast(s.error || 'The suggestion failed.', 'err')
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setBusy(false)
    }
  }
  return { busy, current, setCurrent, ask }
}
