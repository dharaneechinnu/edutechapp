import { Award, Bell, Code, Film, Flame, PlayCircle, Plus } from 'lucide-react'
import { useState } from 'react'
import { api, type Notice } from '../api/client'
import { Confirm, Drawer, DrawerCancel, Empty, Field, Spinner, Status, Switch } from '../components/ui'
import { useDirty } from '../hooks/useDirty'
import { openRow } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'
import { useData } from '../hooks/useData'
import { PageTitle } from '../components/Layout'

const ICONS = { code: Code, flame: Flame, reel: Film, play: PlayCircle, badge: Award }
const LINKS = [
  { value: '/home', label: 'Home' },
  { value: '/reels', label: 'Reels' },
  { value: '/streak', label: 'Streak' },
  { value: '/exercise/cpp', label: 'Practice' },
  { value: '/library', label: 'Courses' },
  { value: '/library?tab=notes', label: 'Courses · Notes (needs the Notes flag on)' },
]

export default function Notifications() {
  const canWrite = useCan('content', true)
  const { data, error, reload } = useData<Notice[]>('/cms/notifications/')
  const [editing, setEditing] = useState<Partial<Notice> | null>(null)

  return (
    <>
      <div className="page-head">
        <PageTitle>Notifications</PageTitle>
        {canWrite ? (
        <button className="btn" onClick={() => setEditing({ title: '', sub: '', icon: 'play', link: '/home', is_published: true })}>
          <Plus size={17} /> New notification
        </button>
        ) : null}
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty icon={<Bell size={30} />} title="Nothing sent yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Message</th>
                  <th style={{ textAlign: 'right' }}>Opened</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.map((n) => {
                  const Icon = ICONS[n.icon as keyof typeof ICONS] ?? Bell
                  return (
                    <tr key={n.id} {...openRow(() => setEditing(n))}>
                      <td>
                        <div className="row">
                          <div className="thumb" style={{ width: 38, height: 38 }}>
                            <Icon size={18} />
                          </div>
                          <div className="grow">
                            <div style={{ fontWeight: 600 }}>{n.title}</div>
                            <div className="small muted clamp2">
                              {n.sub} · {new Date(n.created).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>
                        {n.reads}
                      </td>
                      <td>
                        <Status live={n.is_published} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing ? <NoticeForm readOnly={!canWrite} initial={editing} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), reload())} /> : null}
    </>
  )
}

function NoticeForm({ initial, onClose, onSaved, readOnly }: { initial: Partial<Notice>; onClose: () => void; onSaved: () => void; readOnly?: boolean }) {
  const toast = useToast()
  const isNew = !initial.id
  const [n, setN] = useState(initial)
  const dirty = useDirty(n)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const set = (p: Partial<Notice>) => setN((x) => ({ ...x, ...p }))

  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      await api(isNew ? '/cms/notifications/' : `/cms/notifications/${n.id}/`, { method: isNew ? 'POST' : 'PATCH', body: n })
      toast(isNew ? 'Notification sent' : 'Saved')
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const canSave = !(busy || !n.title?.trim())
  return (
    <Drawer
      dirty={dirty}
      onSave={canSave ? save : undefined}
      readOnly={readOnly}
      title={isNew ? 'New notification' : 'Notification'}
      onClose={onClose}
      footer={
        <>
          {!isNew ? (
            <button className="btn outline" style={{ marginRight: 'auto', color: 'var(--danger)' }} onClick={() => setConfirm(true)}>
              Delete
            </button>
          ) : null}
          <DrawerCancel />
          <button className="btn" onClick={save} disabled={!canSave}>
            {busy ? 'Saving…' : isNew ? 'Send' : 'Save'}
          </button>
        </>
      }
    >
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 600 }}>Show in app</span>
        <Switch checked={!!n.is_published} onChange={(x) => set({ is_published: x })} label="Show in app" />
      </div>
      <Field label="Title">
        <input className="input" maxLength={80} value={n.title} onChange={(e) => set({ title: e.target.value })} placeholder="New reel: Binary search" />
      </Field>
      <Field label="Line 2">
        <input className="input" maxLength={120} value={n.sub} onChange={(e) => set({ sub: e.target.value })} placeholder="C++ & DSA · 48s" />
      </Field>
      <div className="field">
        <span>Icon</span>
        <div className="row" role="radiogroup">
          {Object.entries(ICONS).map(([k, Icon]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={n.icon === k}
              aria-label={k}
              className="icon-btn"
              style={{ width: 44, height: 44, border: `1.5px solid ${n.icon === k ? 'var(--primary)' : 'var(--line)'}`, color: n.icon === k ? 'var(--primary-text)' : undefined }}
              onClick={() => set({ icon: k })}
            >
              <Icon size={19} />
            </button>
          ))}
        </div>
      </div>
      <Field label="Opens">
        <select className="select" value={n.link} onChange={(e) => set({ link: e.target.value })}>
          {LINKS.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
          {n.link && !LINKS.some((l) => l.value === n.link) ? <option value={n.link}>{n.link}</option> : null}
        </select>
      </Field>
      {err ? <div className="error-box">{err}</div> : null}
      {confirm ? (
        <Confirm
          title="Delete this notification?"
          onNo={() => setConfirm(false)}
          onYes={async () => {
            await api(`/cms/notifications/${n.id}/`, { method: 'DELETE' })
            toast('Deleted')
            onSaved()
          }}
        />
      ) : null}
    </Drawer>
  )
}
