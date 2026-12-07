import { Languages as LangIcon, Plus } from 'lucide-react'
import { useState } from 'react'
import { api, type Language } from '../api/client'
import { Drawer, DrawerCancel, Field, Spinner, Switch } from '../components/ui'
import { useDirty } from '../hooks/useDirty'
import { useToast } from '../lib/toast'
import { useData } from '../hooks/useData'
import { PageTitle } from '../components/Layout'
import { useCan } from '../session/useSession'

export default function Languages() {
  const toast = useToast()
  const { data, error, reload, setData } = useData<Language[]>('/cms/languages/')
  const [adding, setAdding] = useState(false)
  const canEdit = useCan('settings', true)

  const setActive = async (l: Language, on: boolean) => {
    setData((d) => d?.map((x) => (x.id === l.id ? { ...x, is_active: on } : x)) ?? d)
    try {
      await api(`/cms/languages/${l.id}/`, { method: 'PATCH', body: { is_active: on } })
      toast(on ? `${l.name} shown in the app` : `${l.name} hidden from the app`)
    } catch (e) {
      toast((e as Error).message, 'err')
      reload()
    }
  }

  return (
    <>
      <div className="page-head">
        <PageTitle>Languages</PageTitle>
        {canEdit ? (
          <button className="btn" onClick={() => setAdding(true)}>
            <Plus size={17} /> Add language
          </button>
        ) : null}
      </div>
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : (
            <table className="table">
              <thead>
                <tr>
                  <th>Language</th>
                  <th>Code</th>
                  <th style={{ width: 90 }}>In app</th>
                </tr>
              </thead>
              <tbody>
                {data.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {l.native_name} {l.default ? <span className="pill live">Required</span> : null}
                      </div>
                      <div className="small muted">{l.name}</div>
                    </td>
                    <td className="mono">{l.code}</td>
                    <td>{l.default ? <span className="small muted">Always</span> : <Switch checked={l.is_active} onChange={(v) => setActive(l, v)} disabled={!canEdit} label={`${l.name} in app`} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="card card-pad stack" style={{ gap: 10 }}>
          <div className="row">
            <LangIcon size={20} style={{ color: 'var(--primary-text)' }} />
            <h2>How languages work</h2>
          </div>
          <div>• English is required for every course, section and lesson.</div>
          <div>• Other languages are optional. Add them in the course editor.</div>
          <div>• Anything not translated shows in English.</div>
          <div>• A new language appears in every course editor and in the app's Settings, with no code change.</div>
        </div>
      </div>
      {adding ? <AddLanguage onClose={() => setAdding(false)} onSaved={() => (setAdding(false), reload())} /> : null}
    </>
  )
}

function AddLanguage({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [l, setL] = useState({ code: '', name: '', native_name: '' })
  const dirty = useDirty(l)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      await api('/cms/languages/', { method: 'POST', body: { ...l, is_active: true } })
      toast(`${l.name} added`)
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const canSave = !(busy || !l.code || !l.name || !l.native_name)
  return (
    <Drawer
      dirty={dirty}
      onSave={canSave ? save : undefined}
      title="Add language"
      onClose={onClose}
      footer={
        <>
          <DrawerCancel />
          <button className="btn" onClick={save} disabled={!canSave}>
            Add
          </button>
        </>
      }
    >
      <Field label="Name in English" hint="e.g. Hindi">
        <input className="input" value={l.name} onChange={(e) => setL({ ...l, name: e.target.value })} />
      </Field>
      <Field label="Name in the language" hint="e.g. हिन्दी">
        <input className="input" value={l.native_name} onChange={(e) => setL({ ...l, native_name: e.target.value })} />
      </Field>
      <Field label="Code" hint="Two letters, e.g. hi. Can't change later.">
        <input className="input mono" value={l.code} maxLength={10} onChange={(e) => setL({ ...l, code: e.target.value.toLowerCase().replace(/[^a-z-]/g, '') })} />
      </Field>
      {err ? <div className="error-box">{err}</div> : null}
    </Drawer>
  )
}
