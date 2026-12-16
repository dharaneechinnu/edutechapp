import { Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { LinkEnd, SuggestionKind, SuggestionRow } from '../api/client'
import { EndLine } from '../components/ConnectionsPanel'
import { PageTitle } from '../components/Layout'
import { SuggestionCard } from '../components/SuggestionCard'
import { Empty, Field, Seg, Spinner } from '../components/ui'
import { useSuggest } from '../hooks/useAssist'
import { useData } from '../hooks/useData'
import { useCan } from '../session/useSession'

type Status = 'pending' | 'all'
const ASK: { value: SuggestionKind; label: string }[] = [
  { value: 'metadata', label: 'Subject and tags' },
  { value: 'links', label: 'Next steps' },
  { value: 'duplicate', label: 'Duplicates' },
  { value: 'path', label: 'A draft path' },
]

/**
 * Everything the AI assistant (or an MCP client) has proposed, for a person to accept, trim or reject. Nothing
 * reaches students before that, and an accepted path is a draft until someone publishes it.
 */
export default function Suggestions() {
  const canWrite = useCan('content', true)
  const [status, setStatus] = useState<Status>('pending')
  const { data, error, reload } = useData<SuggestionRow[]>(`/cms/assist/suggestions/?status=${status}`)

  return (
    <>
      <div className="page-head">
        <PageTitle>AI suggestions</PageTitle>
      </div>
      {error ? (
        <div className="card"><div className="error-box">{error}</div></div>
      ) : (
        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          <div className="card stack" style={{ gap: 12 }}>
            <Seg value={status} onChange={setStatus} label="Show" options={[{ value: 'pending', label: 'Waiting for review' }, { value: 'all', label: 'Everything' }]} />
            {!data ? <Spinner /> : !data.length ? (
              <Empty icon={<Sparkles size={30} />} title={status === 'pending' ? 'Nothing waiting for review' : 'No suggestions yet'} />
            ) : (
              data.map((s) => (
                <div key={s.id} className="stack" style={{ gap: 6 }}>
                  {s.target ? <div className="small"><EndLine e={s.target} /></div> : <div className="small muted">New learning path</div>}
                  <SuggestionCard s={s} readOnly={!canWrite} onDone={reload} />
                </div>
              ))
            )}
          </div>
          {canWrite ? <AskAbout onAsked={reload} /> : null}
        </div>
      )}
    </>
  )
}

function AskAbout({ onAsked }: { onAsked: () => void }) {
  const [kind, setKind] = useState<SuggestionKind>('metadata')
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [picked, setPicked] = useState<LinkEnd | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250)
    return () => clearTimeout(t)
  }, [q])
  const results = useData<LinkEnd[]>(picked ? null : `/cms/search/?q=${encodeURIComponent(term)}`)
  const ai = useSuggest(kind, picked ? `${picked.kind}:${picked.uid}` : null)
  const ask = async () => {
    await ai.ask()
    onAsked()
  }
  return (
    <div className="card stack" style={{ gap: 12 }}>
      <h2 className="section-title" style={{ marginTop: 0 }}>Ask about an item</h2>
      <p className="small muted">The assistant reads the item’s text (never anything about students) and proposes. You review it on the left before anything is saved.</p>
      <Field label="Ask for">
        <select className="select" value={kind} onChange={(e) => setKind(e.target.value as SuggestionKind)}>
          {ASK.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </select>
      </Field>
      {picked ? (
        <div className="list-row">
          <div className="grow"><EndLine e={picked} /></div>
          <button type="button" className="btn ghost sm" onClick={() => setPicked(null)}>Change</button>
        </div>
      ) : (
        <Field label="Item">
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title" />
          <div className="stack" style={{ gap: 2, maxHeight: 220, overflowY: 'auto', marginTop: 6 }} role="listbox" aria-label="Search results">
            {(results.data ?? []).filter((r) => r.kind !== 'path').map((r) => (
              <button key={`${r.kind}:${r.uid}`} type="button" role="option" aria-selected={false} className="btn ghost sm" style={{ justifyContent: 'flex-start', textAlign: 'left' }} onClick={() => setPicked(r)}>
                <EndLine e={r} />
              </button>
            ))}
          </div>
        </Field>
      )}
      <button type="button" className="btn" disabled={!picked || ai.busy} onClick={ask}><Sparkles size={16} /> {ai.busy ? 'Thinking…' : 'Suggest'}</button>
    </div>
  )
}
