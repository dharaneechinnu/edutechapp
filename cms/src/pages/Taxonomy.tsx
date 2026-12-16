import { Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api/client'
import type { SubjectNode, Taxonomy as Tax, TopicNode } from '../api/client'
import { PageTitle } from '../components/Layout'
import { Empty, Spinner } from '../components/ui'
import { useData } from '../hooks/useData'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'

/**
 * Subjects, topics (two levels) and tags: the lists editors pick from in each item's "Subject and tags" section.
 * Every change saves at once. Deleting asks first and says what happens to items that used it.
 */
export default function Taxonomy() {
  const canWrite = useCan('content', true)
  const toast = useToast()
  const { data, error, reload } = useData<Tax>('/cms/taxonomy/')
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try {
      await fn()
      toast(done)
      reload()
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setBusy(false)
    }
  }
  const ask = (label: string, current = '') => {
    const v = window.prompt(label, current)
    return v && v.trim() ? v.trim() : null
  }
  const addSubject = () => {
    const name = ask('New subject, e.g. Science')
    if (name) run(() => api('/cms/subjects/', { method: 'POST', body: { name } }), 'Subject added')
  }
  const addTopic = (s: SubjectNode, parent?: TopicNode) => {
    const name = ask(parent ? `New subtopic under “${parent.name}”` : `New topic in ${s.name}`)
    if (name) run(() => api('/cms/topics/', { method: 'POST', body: { subject: s.id, parent: parent?.id ?? null, name } }), parent ? 'Subtopic added' : 'Topic added')
  }
  const rename = (path: string, current: string, noun: string) => {
    const name = ask(`Rename ${noun}`, current)
    if (name && name !== current) run(() => api(path, { method: 'PATCH', body: { name } }), `${noun[0].toUpperCase()}${noun.slice(1)} renamed`)
  }
  const remove = (path: string, text: string, noun: string) => {
    if (window.confirm(text)) run(() => api(path, { method: 'DELETE' }), `${noun[0].toUpperCase()}${noun.slice(1)} deleted`)
  }

  const tools = (onRename: () => void, onDelete: () => void, label: string) =>
    canWrite ? (
      <span className="row" style={{ gap: 2 }}>
        <button type="button" className="icon-btn" aria-label={`Rename ${label}`} onClick={onRename} disabled={busy}><Pencil size={15} /></button>
        <button type="button" className="icon-btn" aria-label={`Delete ${label}`} onClick={onDelete} disabled={busy}><Trash2 size={15} /></button>
      </span>
    ) : null

  return (
    <>
      <div className="page-head">
        <PageTitle>Subjects &amp; tags</PageTitle>
        {canWrite ? (
          <button className="btn" onClick={addSubject} disabled={busy}>
            <Plus size={17} /> New subject
          </button>
        ) : null}
      </div>
      {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : (
        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          <div className="card">
            <h2 className="section-title" style={{ marginTop: 0 }}>Subjects and topics</h2>
            {!data.subjects.length ? (
              <Empty icon={<Tags size={30} />} title="No subjects yet" action={canWrite ? <button className="btn sm" onClick={addSubject}>Add the first subject</button> : undefined} />
            ) : (
              <div className="stack" style={{ gap: 14 }}>
                {data.subjects.map((s) => (
                  <div key={s.id} className="box">
                    <div className="box-head">
                      <strong className="grow">{s.name}</strong>
                      {tools(
                        () => rename(`/cms/subjects/${s.id}/`, s.name, 'subject'),
                        () => remove(`/cms/subjects/${s.id}/`, `Delete “${s.name}” and its ${s.topics.length} topics? Items that used it keep everything else.`, 'subject'),
                        s.name,
                      )}
                    </div>
                    {s.topics.map((t) => (
                      <div key={t.id} className="stack" style={{ gap: 4, paddingLeft: 8 }}>
                        <div className="list-row">
                          <span className="grow">{t.name}</span>
                          {canWrite ? <button type="button" className="btn ghost sm" onClick={() => addTopic(s, t)} disabled={busy}><Plus size={14} /> Subtopic</button> : null}
                          {tools(
                            () => rename(`/cms/topics/${t.id}/`, t.name, 'topic'),
                            () => remove(`/cms/topics/${t.id}/`, `Delete the topic “${t.name}”${t.children?.length ? ` and its ${t.children.length} subtopics` : ''}?`, 'topic'),
                            t.name,
                          )}
                        </div>
                        {t.children?.map((c) => (
                          <div key={c.id} className="list-row small" style={{ paddingLeft: 18 }}>
                            <span className="grow muted">↳ {c.name}</span>
                            {tools(
                              () => rename(`/cms/topics/${c.id}/`, c.name, 'subtopic'),
                              () => remove(`/cms/topics/${c.id}/`, `Delete the subtopic “${c.name}”?`, 'subtopic'),
                              c.name,
                            )}
                          </div>
                        ))}
                      </div>
                    ))}
                    {canWrite ? (
                      <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => addTopic(s)} disabled={busy}>
                        <Plus size={14} /> Topic
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="card">
            <h2 className="section-title" style={{ marginTop: 0 }}>Tags · {data.tags.length}</h2>
            <p className="small muted">Tags are made as editors type them, always in lower case. Renaming a tag to one that exists merges the two.</p>
            {!data.tags.length ? <span className="small muted">No tags yet.</span> : (
              <div className="stack" style={{ gap: 4 }}>
                {data.tags.map((t) => (
                  <div key={t.id} className="list-row">
                    <span className="grow">{t.name}</span>
                    <span className="small muted">{t.used} {t.used === 1 ? 'item' : 'items'}</span>
                    {tools(
                      () => rename(`/cms/tags/${t.id}/`, t.name, 'tag'),
                      () => remove(`/cms/tags/${t.id}/`, `Delete the tag “${t.name}”? It comes off ${t.used} ${t.used === 1 ? 'item' : 'items'}.`, 'tag'),
                      t.name,
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
