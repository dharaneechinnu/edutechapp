import { Award, Bell, Code, Eye, EyeOff, Film, Flame, Link2, Pencil, PlayCircle, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { api, type Notice } from '../api/client'
import { Drawer, Empty, Field, SaveButtons, Spinner, Status, StatusTiles } from '../components/ui'
import { BulkBar, DeleteDialog, RowMenu, SelectAllCell, SelectCell } from '../components/list'
import { useEditorUrl, usePublishRows, useSelection } from '../hooks/useListActions'
import { usePublish } from '../hooks/usePublish'
import { useDirtyState } from '../hooks/useDirty'
import { useUrlState } from '../hooks/useUrlState'
import { byStatus, copyLink, openRow, type StatusFilter } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'
import { useData } from '../hooks/useData'
import { PageTitle } from '../components/Layout'
import { NoticePreview } from '../components/NoticePreview'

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
  const [status, setStatus] = useUrlState<StatusFilter>('status', 'all')
  const toast = useToast()
  const [deleting, setDeleting] = useState<number[] | null>(null)
  const shown = byStatus(data ?? [], status)
  const sel = useSelection(shown.map((n) => n.id))
  const { publish, busy: publishing } = usePublishRows<number>((id) => `/cms/notifications/${id}/`, reload)
  const liveOf = (ids: number[]) => ids.map((id) => ({ id, live: !!data?.find((x) => x.id === id)?.is_published }))
  useEditorUrl({ base: '/notifications', rows: data, current: editing ? editing.id ?? 'new' : null, open: setEditing, openNew: canWrite ? () => setEditing({ title: '', sub: '', icon: 'play', link: '/home', is_published: false }) : undefined })

  return (
    <>
      <div className="page-head">
        <PageTitle>Notifications</PageTitle>
        {canWrite ? (
        <button className="btn" onClick={() => setEditing({ title: '', sub: '', icon: 'play', link: '/home', is_published: false })}>
          <Plus size={17} /> New notification
        </button>
        ) : null}
      </div>
      {data && data.length ? <StatusTiles items={data} value={status} onChange={setStatus} /> : null}
      {canWrite ? (
        <BulkBar count={sel.count} noun={['notification', 'notifications']} busy={publishing} onClear={sel.clear} onPublish={(v) => publish(liveOf(sel.ids), v).then(sel.clear)} onDelete={() => setDeleting(sel.ids)} />
      ) : null}
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty icon={<Bell size={30} />} title="Nothing sent yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {canWrite ? <SelectAllCell sel={sel} /> : null}
                  <th>Message</th>
                  <th style={{ textAlign: 'right' }}>Opened</th>
                  <th>Status</th>
                  <th className="menu-cell"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((n) => {
                  const Icon = ICONS[n.icon as keyof typeof ICONS] ?? Bell
                  return (
                    <tr key={n.id} {...openRow(() => setEditing(n))} aria-selected={sel.has(n.id) || undefined}>
                      {canWrite ? <SelectCell sel={sel} id={n.id} label={n.title} /> : null}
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
                      <RowMenu
                      label={n.title}
                      items={[
                        { label: canWrite ? 'Edit' : 'View', icon: Pencil, onClick: () => setEditing(n) },
                        ...(canWrite ? [{ label: n.is_published ? 'Unpublish' : 'Publish', icon: n.is_published ? EyeOff : Eye, onClick: () => publish([{ id: n.id, live: n.is_published }], !n.is_published) },] : []),
                        { label: 'Copy link', icon: Link2, onClick: () => copyLink(`/notifications/${n.uid}/edit`, toast) },
                        ...(canWrite ? ['sep' as const, { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleting([n.id]) }] : []),
                      ]}
                    />
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {deleting ? (
        <DeleteDialog
          kind="notification"
          ids={deleting}
          noun={['notification', 'notifications']}
          path={(id) => `/cms/notifications/${id}/`}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            sel.clear()
            reload()
          }}
        />
      ) : null}
      {editing ? <NoticeForm key={editing.id ?? 'new'} readOnly={!canWrite} initial={editing} onClose={() => setEditing(null)} onSaved={(next) => (setEditing(next), reload())} /> : null}
    </>
  )
}

function NoticeForm({ initial, onClose, onSaved, readOnly }: { initial: Partial<Notice>; onClose: () => void; onSaved: (next: Notice | null) => void; readOnly?: boolean }) {
  const toast = useToast()
  const isNew = !initial.id
  const [n, setN] = useState(initial)
  const { dirty, markClean } = useDirtyState(n)
  const [saved, setSaved] = useState<Partial<Notice>>(() => structuredClone(initial))
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = (p: Partial<Notice>) => setN((x) => ({ ...x, ...p }))

  const save = async (close = false) => {
    setBusy(true)
    setErr(null)
    try {
      const out = await api<Notice>(isNew ? '/cms/notifications/' : `/cms/notifications/${n.id}/`, { method: isNew ? 'POST' : 'PATCH', body: n })
      toast(n.is_published && !saved.is_published ? 'Sent. Learners see it in their inbox now.' : !n.is_published && saved.is_published ? 'Hidden from learners' : isNew ? 'Saved as a draft' : 'Saved')
      markClean(n)
      setSaved(structuredClone(n))
      setSavedAt(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))
      onSaved(close || !out ? null : out)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const canSave = !(busy || !n.title?.trim())
  const publish = usePublish(!!n.is_published, (x) => set({ is_published: x }), save)
  const discard = () => {
    setN(structuredClone(saved))
    setErr(null)
  }
  return (
    <Drawer
      dirty={dirty}
      onSave={canSave ? () => save(false) : undefined}
      live={isNew ? undefined : !!saved.is_published}
      status={savedAt ? `Saved at ${savedAt}` : isNew ? 'Saved as a draft until you send it' : null}
      readOnly={readOnly}
      title={isNew ? 'New notification' : 'Notification'}
      onClose={onClose}
      aside={<NoticePreview n={n} opens={LINKS.find((l) => l.value === n.link)?.label ?? n.link ?? 'Home'} />}
      footer={<SaveButtons isNew={isNew} busy={busy} canSave={canSave} onSave={save} onDiscard={discard} publish={{ live: !!saved.is_published, onChange: publish, labels: ['Send', 'Hide'] }} noun="notification" />}
    >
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
    </Drawer>
  )
}
