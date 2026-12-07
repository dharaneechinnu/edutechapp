import { CheckCircle2, ExternalLink, MessageSquare, ShieldCheck, UserCheck, XCircle } from 'lucide-react'
import { useState } from 'react'
import { api, type AuthEvent, type Page, type SmsInfo } from '../api/client'
import { Seg, Spinner } from '../components/ui'
import { useToast } from '../lib/toast'
import { useData } from '../hooks/useData'
import { Pager } from './Learners'
import { PageTitle } from '../components/Layout'
import { useCan } from '../session/useSession'

const BAD = new Set(['otp_bad', 'otp_send_failed', 'locked', 'staff_bad', 'disabled'])
const ADMIN_BASE = (import.meta.env.VITE_ADMIN_URL ?? '/admin/').replace(/\/?$/, '/')

export default function Security() {
  const toast = useToast()
  const { data: sms, error: smsErr, setData: setSms } = useData<SmsInfo>('/cms/sms/')
  const [saving, setSaving] = useState<string | null>(null)
  const canEdit = useCan('settings', true)
  const [show, setShow] = useState<'all' | 'problems'>('all')
  const [page, setPage] = useState(1)
  const { data: events } = useData<Page<AuthEvent>>(`/cms/auth-events/?page=${page}`)

  const pick = async (key: string) => {
    if (!sms || key === sms.provider) return
    setSaving(key)
    try {
      setSms(await api<SmsInfo>('/cms/sms/', { method: 'PUT', body: { provider: key } }))
      toast('SMS provider switched')
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setSaving(null)
    }
  }

  const rows = (events?.results ?? []).filter((e) => show === 'all' || BAD.has(e.kind))

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-head">
        <PageTitle>Login &amp; security</PageTitle>
      </div>

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <section className="card card-pad stack">
          <div className="row">
            <MessageSquare size={20} style={{ color: 'var(--primary-text)' }} />
            <h2 className="grow">Real users · SMS provider</h2>
          </div>
          {smsErr ? <div className="error-box">{smsErr}</div> : !sms ? <Spinner /> : (
            <div className="stack" style={{ gap: 8 }} role="radiogroup" aria-label="SMS provider">
              {sms.options.map((o) => {
                const on = sms.provider === o.key
                return (
                  <button
                    key={o.key}
                    role="radio"
                    aria-checked={on}
                    disabled={!!saving || !canEdit}
                    onClick={() => pick(o.key)}
                    className="box"
                    style={{ flexDirection: 'row', alignItems: 'center', cursor: 'pointer', textAlign: 'left', background: on ? 'var(--sel)' : 'transparent', borderColor: on ? 'var(--primary)' : undefined }}
                  >
                    <span style={{ width: 18, height: 18, borderRadius: 9, border: `5px solid ${on ? 'var(--primary)' : 'var(--line)'}` }} />
                    <span className="grow" style={{ fontWeight: 700 }}>{o.label}</span>
                    {o.ready ? (
                      <span className="pill live">
                        <CheckCircle2 size={13} /> Keys set
                      </span>
                    ) : (
                      <span className="pill draft">
                        <XCircle size={13} /> Keys missing
                      </span>
                    )}
                  </button>
                )
              })}
              <div className="small muted">API keys live in the server settings, never here. Console only prints codes (development).</div>
            </div>
          )}
        </section>

        <section className="card card-pad stack">
          <div className="row">
            <UserCheck size={20} style={{ color: 'var(--green-text)' }} />
            <h2 className="grow">Demo accounts</h2>
          </div>
          <div>Demo accounts sign in on the normal login screen but never get an SMS. Each one has a fixed code or accepts any code.</div>
          <div className="small muted">Use them for store review, team demos and testing. They follow the same phone number rules as real users.</div>
          {canEdit ? <a className="btn outline" href={`${ADMIN_BASE}security/demoaccount/`} target="_blank" rel="noreferrer" style={{ alignSelf: 'flex-start' }}>
            Manage in Django admin <ExternalLink size={15} />
          </a> : null}
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <ShieldCheck size={20} style={{ color: 'var(--primary-text)' }} />
          <h2 className="grow">Login activity</h2>
          <Seg
            value={show}
            onChange={setShow}
            options={[
              { value: 'all', label: 'All' },
              { value: 'problems', label: 'Problems' },
            ]}
          />
        </div>
        <div className="table-wrap" style={{ marginTop: 10 }}>
          {!events ? <Spinner /> : (
            <table className="table">
              <thead>
                <tr>
                  <th>What</th>
                  <th>Who</th>
                  <th className="hide-sm">From</th>
                  <th className="hide-sm">When</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <span className={`pill ${BAD.has(e.kind) ? 'red' : e.kind === 'demo_login' ? 'purple' : 'live'}`}>{e.label}</span>
                      {e.detail ? <div className="small muted" style={{ marginTop: 4 }}>{e.detail}</div> : null}
                    </td>
                    <td className="mono">{e.who || '—'}</td>
                    <td className="hide-sm small muted">{e.ip ?? '—'}</td>
                    <td className="hide-sm small muted">{new Date(e.created).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td>
                  </tr>
                ))}
                {!rows.length ? (
                  <tr>
                    <td colSpan={4} className="muted">Nothing here yet</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          )}
        </div>
      </section>
      {events ? <Pager page={page} count={events.count} size={25} onPage={setPage} /> : null}
    </div>
  )
}
