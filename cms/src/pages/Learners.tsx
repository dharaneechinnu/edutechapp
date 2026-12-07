import { ChevronLeft, ChevronRight, Flame, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type Learner, type Page } from '../api/client'
import { Empty, SearchBox, Spinner, Switch } from '../components/ui'
import { fmtDate } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useData } from '../hooks/useData'
import { PageTitle } from '../components/Layout'
import { useCan } from '../session/useSession'

const STAGE: Record<string, string> = { school: 'School', college: 'College', grad: 'Fresher', self: 'Self-learner' }

export function Pager({ page, count, size, onPage }: { page: number; count: number; size: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(count / size))
  if (pages < 2) return null
  return (
    <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
      <span className="small muted num">
        Page {page} of {pages}
      </span>
      <button className="icon-btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
        <ChevronLeft size={18} />
      </button>
      <button className="icon-btn" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
        <ChevronRight size={18} />
      </button>
    </div>
  )
}

const maskPhone = (p: string) => (p.length >= 10 ? `+91 ${p.slice(0, 2)}•••• ${p.slice(-4)}` : p)

export default function Learners() {
  const toast = useToast()
  const canEdit = useCan('learners', true)
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(1)
  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [q])
  const params = new URLSearchParams({ page: String(page), ...(term ? { q: term } : {}) })
  const { data, error, setData } = useData<Page<Learner>>(`/cms/learners/?${params}`)

  const setActive = async (l: Learner, v: boolean) => {
    setData((d) => (d ? { ...d, results: d.results.map((x) => (x.id === l.id ? { ...x, is_active: v } : x)) } : d))
    try {
      await api(`/cms/learners/${l.id}/`, { method: 'PATCH', body: { is_active: v } })
      toast(v ? 'Account turned on' : 'Account turned off')
    } catch (e) {
      toast((e as Error).message, 'err')
    }
  }

  return (
    <>
      <div className="page-head">
        <PageTitle>Learners</PageTitle>
        {data ? <span className="pill blue num">{data.count} total</span> : null}
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <SearchBox value={q} onChange={setQ} placeholder="Search name or phone" />
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.results.length === 0 ? (
          <Empty icon={<Users size={30} />} title="No learners yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Learner</th>
                  <th style={{ textAlign: 'right' }}>XP</th>
                  <th style={{ textAlign: 'right' }}>Streak</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Likes</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Comments</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Practice</th>
                  <th className="hide-sm">Joined</th>
                  <th>Active</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {l.name || 'No name yet'} {l.is_demo ? <span className="pill purple">Demo</span> : null}
                      </div>
                      <div className="small muted num">
                        {maskPhone(l.phone)} {l.stage ? `· ${STAGE[l.stage] ?? l.stage}` : ''}
                      </div>
                    </td>
                    <td className="num" style={{ textAlign: 'right', fontWeight: 600 }}>
                      {l.xp}
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>
                      <span className="counts">
                        <span>
                          <Flame size={14} /> {l.streak}
                        </span>
                      </span>
                    </td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>
                      {l.likes}
                    </td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>
                      {l.comments}
                    </td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>
                      {l.attempts}
                    </td>
                    <td className="hide-sm muted">{fmtDate(l.date_joined)}</td>
                    <td>
                      <Switch checked={l.is_active} onChange={(v) => setActive(l, v)} label={`${l.name || l.phone} active`} disabled={!canEdit} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {data ? <Pager page={page} count={data.count} size={25} onPage={setPage} /> : null}
    </>
  )
}
