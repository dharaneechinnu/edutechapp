import { PlayCircle, Plus } from 'lucide-react'
import { useState } from 'react'
import { api, type Options, type Video } from '../api/client'
import { Confirm, Drawer, DrawerCancel, Empty, Field, Spinner, Status, PublishPanel, StatusTabs } from '../components/ui'
import { useDirty } from '../hooks/useDirty'
import { openRow, slugify, byStatus, type StatusFilter } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'
import { useData } from '../hooks/useData'
import { PageTitle } from '../components/Layout'

export default function Videos({ embedded = false }: { /** Shown inside the Activities page, which supplies the title. */ embedded?: boolean }) {
  const canWrite = useCan('content', true)
  const { data, error, reload } = useData<Video[]>('/cms/videos/')
  const [status, setStatus] = useState<StatusFilter>('all')
  const { data: opts } = useData<Options>('/cms/options/')
  const [editing, setEditing] = useState<Partial<Video> | null>(null)

  return (
    <>
      <div className="page-head">
        {embedded ? <div /> : <PageTitle>Videos</PageTitle>}
        {canWrite ? (
        <button className="btn" onClick={() => setEditing({ slug: '', title: '', duration: '5:00', video_url: '', course: opts?.courses[0]?.slug, is_published: false, order: 0 })}>
          <Plus size={17} /> New video
        </button>
        ) : null}
      </div>
      {data && data.length ? <StatusTabs items={data} value={status} onChange={setStatus} /> : null}
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty icon={<PlayCircle size={30} />} title="No videos yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Video</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Started</th>
                  <th style={{ textAlign: 'right' }}>Finished</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {byStatus(data, status).map((v) => (
                  <tr key={v.id} {...openRow(() => setEditing(v))}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{v.title}</div>
                      <div className="small muted">
                        {v.duration} · {v.course_title}
                        {v.video_url ? '' : ' · no video link yet'}
                      </div>
                    </td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>
                      {v.views}
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>
                      {v.completed}
                    </td>
                    <td>
                      <Status live={v.is_published} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing ? <VideoForm readOnly={!canWrite} initial={editing} opts={opts} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), reload())} /> : null}
    </>
  )
}

function VideoForm({ initial, opts, onClose, onSaved, readOnly }: { initial: Partial<Video>; opts: Options | null; onClose: () => void; onSaved: () => void; readOnly?: boolean }) {
  const toast = useToast()
  const isNew = !initial.id
  const [v, setV] = useState(initial)
  const dirty = useDirty(v)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const set = (p: Partial<Video>) => setV((x) => ({ ...x, ...p }))

  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      await api(isNew ? '/cms/videos/' : `/cms/videos/${v.id}/`, { method: isNew ? 'POST' : 'PATCH', body: { ...v, slug: v.slug || slugify(v.title ?? '') } })
      toast('Video saved')
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const canSave = !(busy || !v.title?.trim())
  return (
    <Drawer
      aside={<PublishPanel live={!!v.is_published} onChange={(v) => set({ is_published: v })} meta={[{ label: 'ID', value: <span className="mono">{v.slug || 'Made from the title'}</span> }]} />}
      dirty={dirty}
      onSave={canSave ? save : undefined}
      readOnly={readOnly}
      title={isNew ? 'New video' : v.title}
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
            {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <Field label="Title">
        <input className="input" value={v.title} onChange={(e) => set({ title: e.target.value, ...(isNew ? { slug: slugify(e.target.value) } : {}) })} />
      </Field>
      <div className="grid grid-2">
        <Field label="Course">
          <select className="select" value={v.course} onChange={(e) => set({ course: e.target.value })}>
            {opts?.courses.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Length" hint="m:ss">
          <input className="input" value={v.duration} onChange={(e) => set({ duration: e.target.value })} />
        </Field>
      </div>
      <Field label="Video link" hint="MP4 or HLS link from your video host">
        <input className="input" value={v.video_url} onChange={(e) => set({ video_url: e.target.value })} placeholder="https://…" />
      </Field>
      <Field label="ID" hint={v.id ? 'Fixed once created · the app links to it' : 'Leave empty to make one from the title'}>
        <input className="input mono" value={v.slug} readOnly={!!v.id} placeholder={slugify(v.title ?? '') || 'auto'} onChange={(e) => set({ slug: slugify(e.target.value) })} />
      </Field>
      {err ? <div className="error-box">{err}</div> : null}
      {confirm ? (
        <Confirm
          title="Delete this video?"
          onNo={() => setConfirm(false)}
          onYes={async () => {
            await api(`/cms/videos/${v.id}/`, { method: 'DELETE' })
            toast('Video deleted')
            onSaved()
          }}
        />
      ) : null}
    </Drawer>
  )
}
