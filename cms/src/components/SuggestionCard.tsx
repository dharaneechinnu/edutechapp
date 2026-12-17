import { Check, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api/client'
import type { SuggestionRow } from '../api/client'
import { useToast } from '../lib/toast'

type Row = { key: string; label: string; value: string }
const LIST_KEY: Record<string, string> = { links: 'links', path: 'steps', duplicate: 'duplicates' }
const RELATION: Record<string, string> = { next: 'Next', related: 'Related', practice: 'Practice', prerequisite: 'Before this', alternative: 'Another way', advanced: 'Go further' }

/** The parts of a proposal staff can keep or drop one by one (that is how they edit it). */
function rowsOf(s: SuggestionRow): Row[] {
  const p = s.payload
  if (s.kind === 'metadata') {
    const labels: Record<string, string> = { description: 'Description', subject: 'Subject', topic: 'Topic', subtopic: 'Subtopic', tags: 'Tags', objectives: 'Objectives', difficulty: 'Difficulty', minutes: 'Minutes' }
    return Object.keys(labels).filter((k) => p[k] !== undefined).map((k) => ({ key: k, label: labels[k], value: Array.isArray(p[k]) ? (p[k] as string[]).join(', ') : String(p[k]) }))
  }
  if (s.kind === 'notify') {
    return [
      { key: 'title', label: 'Title', value: String(p.title ?? '') },
      ...(p.sub ? [{ key: 'sub', label: 'Line under it', value: String(p.sub) }] : []),
      { key: 'link', label: 'Opens', value: String(p.link ?? '') },
    ]
  }
  const list = (p[LIST_KEY[s.kind]] as Record<string, unknown>[]) ?? []
  return list.map((x, i) => ({
    key: String(i),
    label: s.kind === 'links' ? RELATION[String(x.relation)] ?? String(x.relation) : s.kind === 'path' ? `Step ${i + 1}${x.required === false ? ' · optional' : ''}` : 'Looks like',
    value: `${x.title ?? x.target ?? x.item}${x.note ? ` · “${x.note}”` : ''}${x.reason ? ` · ${x.reason}` : ''}`,
  }))
}

function edited(s: SuggestionRow, keep: Set<string>) {
  const p = s.payload
  if (s.kind === 'metadata') return Object.fromEntries(Object.entries(p).filter(([k]) => keep.has(k)))
  const key = LIST_KEY[s.kind]
  return { ...p, [key]: ((p[key] as unknown[]) ?? []).filter((_, i) => keep.has(String(i))) }
}

/**
 * One AI suggestion: what it proposes, with a tick per part. Untick what you don't want, then accept. Nothing is
 * written until you accept; a path is saved as a draft for you to check and publish.
 */
export function SuggestionCard({ s, readOnly, onDone }: { s: SuggestionRow; readOnly?: boolean; onDone: (s: SuggestionRow) => void }) {
  const toast = useToast()
  const rows = rowsOf(s)
  const [keep, setKeep] = useState(() => new Set(rows.map((r) => r.key)))
  const [busy, setBusy] = useState(false)
  const all = keep.size === rows.length
  const title = s.kind === 'path' ? String(s.payload.title ?? 'Learning path') : s.kind === 'notify' ? 'Learner notification' : null
  // A notification is accepted or rejected whole: its title, line and link belong together.
  const whole = s.kind === 'duplicate' || s.kind === 'notify'

  const decide = async (action: 'accept' | 'reject') => {
    setBusy(true)
    try {
      const body = action === 'accept' && !all ? { payload: edited(s, keep) } : {}
      const out = await api<SuggestionRow>(`/cms/assist/suggestions/${s.id}/${action}/`, { method: 'POST', body })
      toast(action === 'reject' ? 'Suggestion rejected' : s.kind === 'path' ? 'Saved as a draft path' : s.kind === 'notify' ? 'Saved as an unpublished notification' : s.kind === 'duplicate' ? 'Noted' : 'Added')
      onDone(out)
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setBusy(false)
    }
  }

  if (s.status === 'failed') return <div className="error-box small">{s.error || 'The suggestion failed.'}</div>
  return (
    <div className="box" aria-label="AI suggestion">
      <div className="row" style={{ gap: 6 }}>
        <span className="pill blue"><Sparkles size={12} aria-hidden /> AI</span>
        <strong className="grow small">{title ?? (s.kind === 'duplicate' ? 'Possible duplicates' : 'Suggested')}</strong>
        <span className="small muted">{s.source === 'mcp' ? 'From an MCP client' : s.provider}</span>
      </div>
      {!rows.length ? <span className="small muted">{s.kind === 'duplicate' ? 'No duplicates found.' : 'Nothing to add.'}</span> : null}
      <div className="stack" style={{ gap: 4 }}>
        {rows.map((r) => (
          <label key={r.key} className="row small" style={{ gap: 8, alignItems: 'flex-start' }}>
            {s.status === 'pending' && !readOnly && !whole ? (
              <input type="checkbox" checked={keep.has(r.key)} onChange={(e) => { const k = new Set(keep); if (e.target.checked) k.add(r.key); else k.delete(r.key); setKeep(k) }} />
            ) : null}
            <span><span className="muted">{r.label}:</span> {r.value}</span>
          </label>
        ))}
      </div>
      {s.status === 'pending' && !readOnly ? (
        <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost sm" disabled={busy} onClick={() => decide('reject')}><X size={14} /> {s.kind === 'duplicate' ? 'Dismiss' : 'Reject'}</button>
          {s.kind !== 'duplicate' ? (
            <button type="button" className="btn sm" disabled={busy || !keep.size} onClick={() => decide('accept')}><Check size={14} /> {all ? 'Accept' : `Accept ${keep.size} of ${rows.length}`}</button>
          ) : null}
        </div>
      ) : s.status !== 'pending' ? <span className="small muted">{s.status === 'rejected' ? 'Rejected' : s.status === 'edited' ? 'Accepted with changes' : 'Accepted'}{s.decided_by ? ` by ${s.decided_by}` : ''}</span> : null}
    </div>
  )
}
