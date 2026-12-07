import { Eye, EyeOff, MessageCircle, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Comment, type Page } from '../api/client'
import { Confirm, Empty, SearchBox, Seg, Spinner } from '../components/ui'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'
import { useData } from '../hooks/useData'
import { Pager } from './Learners'
import { PageTitle } from '../components/Layout'

type Show = 'all' | 'visible' | 'hidden'

export default function Comments() {
  const canModerate = useCan('comments', true)
  const toast = useToast()
  const [show, setShow] = useState<Show>('all')
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(1)
  const [del, setDel] = useState<Comment | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [q])

  const params = new URLSearchParams({ page: String(page), ...(term ? { q: term } : {}), ...(show !== 'all' ? { is_hidden: String(show === 'hidden') } : {}) })
  const { data, error, reload, setData } = useData<Page<Comment>>(`/cms/comments/?${params}`)

  const toggle = async (c: Comment) => {
    const next = !c.is_hidden
    setData((d) => (d ? { ...d, results: d.results.map((x) => (x.id === c.id ? { ...x, is_hidden: next } : x)) } : d))
    try {
      await api(`/cms/comments/${c.id}/`, { method: 'PATCH', body: { is_hidden: next } })
      toast(next ? 'Hidden from the app' : 'Visible again')
    } catch (e) {
      toast((e as Error).message, 'err')
      reload()
    }
  }

  return (
    <>
      <div className="page-head">
        <PageTitle>Comments</PageTitle>
      </div>
      <div className="row" style={{ flexWrap: 'wrap', marginBottom: 14 }}>
        <SearchBox value={q} onChange={setQ} placeholder="Search comments or names" />
        <div className="grow" />
        <Seg
          value={show}
          onChange={(v) => {
            setShow(v)
            setPage(1)
          }}
          options={[
            { value: 'all', label: 'All' },
            { value: 'visible', label: 'Visible' },
            { value: 'hidden', label: 'Hidden' },
          ]}
        />
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.results.length === 0 ? (
          <Empty icon={<MessageCircle size={30} />} title="No comments" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Comment</th>
                  <th className="hide-sm">Reel</th>
                  <th style={{ width: 1 }} aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data.results.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div style={{ fontWeight: 600, opacity: c.is_hidden ? 0.55 : 1 }}>
                        {c.text} {c.is_hidden ? <span className="pill draft">Hidden from learners</span> : null}
                      </div>
                      <div className="small muted">
                        <span className="show-sm">{c.reel_title} · </span>
                        {c.user_name} · {new Date(c.created).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                      </div>
                    </td>
                    <td className="hide-sm muted">{c.reel_title}</td>
                    <td>
                      <div className="row" style={{ gap: 4, justifyContent: 'flex-end', flexWrap: 'nowrap' }} hidden={!canModerate}>
                        <button className="btn outline sm" onClick={() => toggle(c)} title={c.is_hidden ? 'Learners will see it again' : 'Learners stop seeing it; you can undo'} aria-label={c.is_hidden ? 'Show comment' : 'Hide comment'}>
                          {c.is_hidden ? <Eye size={15} /> : <EyeOff size={15} />}
                          <span className="hide-sm">{c.is_hidden ? 'Show' : 'Hide'}</span>
                        </button>
                        <button className="icon-btn danger" onClick={() => setDel(c)} title="Delete" aria-label="Delete comment">
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {data ? <Pager page={page} count={data.count} size={25} onPage={setPage} /> : null}
      {del ? (
        <Confirm
          title="Delete this comment?"
          text={`“${del.text}”`}
          onNo={() => setDel(null)}
          onYes={async () => {
            await api(`/cms/comments/${del.id}/`, { method: 'DELETE' })
            setDel(null)
            toast('Comment deleted')
            reload()
          }}
        />
      ) : null}
    </>
  )
}
