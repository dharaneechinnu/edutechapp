import { Flag as FlagIcon, Plus } from 'lucide-react'
import { useState } from 'react'
import { api, type Flag } from '../api/client'
import { Confirm, Drawer, DrawerCancel, Empty, Field, Spinner, StringList, Switch } from '../components/ui'
import { useDirty } from '../hooks/useDirty'
import { openRow } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useData } from '../hooks/useData'
import { PageTitle } from '../components/Layout'
import { useCan } from '../session/useSession'

const AUDIENCE = { everyone: 'Everyone', learners: 'Learners', staff: 'Staff only' }
const PLATFORMS = ['android', 'ios', 'web']
const PLATFORM_LABEL: Record<string, string> = { android: 'Android', ios: 'iOS', web: 'Web' }
const blank: Partial<Flag> = { key: '', name: '', description: '', enabled: false, audience: 'everyone', rollout: 100, platforms: [], min_app_version: '', testers: [] }

function who(f: Flag) {
  const parts = [AUDIENCE[f.audience]]
  if (f.rollout < 100) parts.push(`${f.rollout}%`)
  if (f.platforms.length) parts.push(f.platforms.map((p) => PLATFORM_LABEL[p] ?? p).join(', '))
  if (f.min_app_version) parts.push(`app ${f.min_app_version}+`)
  if (f.testers.length) parts.push(`${f.testers.length} testers`)
  return parts.join(' · ')
}

export default function Flags() {
  const toast = useToast()
  const { data, error, reload, setData } = useData<Flag[]>('/cms/flags/')
  const [editing, setEditing] = useState<Partial<Flag> | null>(null)
  const canEdit = useCan('settings', true)

  const toggle = async (f: Flag, on: boolean) => {
    setData((d) => d?.map((x) => (x.id === f.id ? { ...x, enabled: on } : x)) ?? d)
    try {
      await api(`/cms/flags/${f.id}/`, { method: 'PATCH', body: { enabled: on } })
      toast(`${f.name} ${on ? 'on' : 'off'}`)
    } catch (e) {
      toast((e as Error).message, 'err')
      reload()
    }
  }

  return (
    <>
      <div className="page-head">
        <PageTitle>Feature flags</PageTitle>
        {canEdit ? (
          <button className="btn" onClick={() => setEditing(blank)}>
            <Plus size={17} /> New flag
          </button>
        ) : null}
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty icon={<FlagIcon size={30} />} title="No flags yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Flag</th>
                  <th className="hide-sm">Who gets it</th>
                  <th style={{ width: 70 }}>On</th>
                </tr>
              </thead>
              <tbody>
                {data.map((f) => (
                  <tr key={f.id} {...openRow(() => setEditing(f))}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{f.name}</div>
                      <div className="small muted mono">{f.key}</div>
                    </td>
                    <td className="hide-sm muted">{who(f)}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <Switch checked={f.enabled} onChange={(v) => toggle(f, v)} label={`${f.name} on`} disabled={!canEdit} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="small muted" style={{ marginTop: 12 }}>
        The app checks flags on launch and on refresh. Use the key in app code, e.g. <span className="mono">useFlag('reel_comments')</span>.
      </p>
      {editing ? <FlagForm initial={editing} readOnly={!canEdit} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), reload())} /> : null}
    </>
  )
}

function FlagForm({ initial, readOnly, onClose, onSaved }: { initial: Partial<Flag>; readOnly?: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const isNew = !initial.id
  const [f, setF] = useState<Partial<Flag>>(structuredClone(initial))
  const dirty = useDirty(f)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const set = (p: Partial<Flag>) => setF((x) => ({ ...x, ...p }))

  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      await api(isNew ? '/cms/flags/' : `/cms/flags/${f.id}/`, { method: isNew ? 'POST' : 'PATCH', body: { ...f, testers: (f.testers ?? []).filter((t) => t.trim()) } })
      toast('Flag saved')
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const canSave = !(busy || !f.key?.trim() || !f.name?.trim())
  return (
    <Drawer
      readOnly={readOnly}
      dirty={dirty}
      onSave={canSave ? save : undefined}
      title={isNew ? 'New flag' : f.name}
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
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 600 }}>On</span>
        <Switch checked={!!f.enabled} onChange={(v) => set({ enabled: v })} label="Flag on" />
      </div>
      <div className="grid grid-2">
        <Field label="Name">
          <input className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Key" hint="lower_snake_case, used in code">
          <input className="input mono" value={f.key} disabled={!isNew} onChange={(e) => set({ key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })} />
        </Field>
      </div>
      <Field label="What it does">
        <input className="input" value={f.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>

      <h3 className="section-title">Who gets it</h3>
      <div className="grid grid-2">
        <Field label="Audience">
          <select className="select" value={f.audience} onChange={(e) => set({ audience: e.target.value as Flag['audience'] })}>
            {Object.entries(AUDIENCE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`Rollout · ${f.rollout ?? 100}%`} hint="Same people stay in as you raise it">
          <input type="range" min={0} max={100} step={5} value={f.rollout ?? 100} onChange={(e) => set({ rollout: Number(e.target.value) })} />
        </Field>
        <Field label="Minimum app version" hint="Empty = any">
          <input className="input" value={f.min_app_version} placeholder="1.2.0" onChange={(e) => set({ min_app_version: e.target.value })} />
        </Field>
        <div className="field">
          <span>Platforms</span>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {PLATFORMS.map((p) => {
              const on = !f.platforms?.length || f.platforms.includes(p)
              return (
                <label key={p} className="row" style={{ gap: 6, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => {
                      const cur = f.platforms?.length ? f.platforms : PLATFORMS
                      const next = on ? cur.filter((x) => x !== p) : [...cur, p]
                      set({ platforms: next.length === PLATFORMS.length ? [] : next })
                    }}
                  />
                  {PLATFORM_LABEL[p]}
                </label>
              )
            })}
          </div>
        </div>
      </div>
      <Field label="Testers" hint="Phone numbers that always get it while the flag is on">
        <StringList value={f.testers ?? []} onChange={(v) => set({ testers: v })} placeholder="98765 43210" addLabel="Add tester" />
      </Field>
      {err ? <div className="error-box">{err}</div> : null}
      {confirm ? (
        <Confirm
          title="Delete this flag?"
          text="The app treats a missing flag as off."
          onNo={() => setConfirm(false)}
          onYes={async () => {
            await api(`/cms/flags/${f.id}/`, { method: 'DELETE' })
            toast('Flag deleted')
            onSaved()
          }}
        />
      ) : null}
    </Drawer>
  )
}
