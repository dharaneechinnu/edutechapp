import { Download, Link2, Package, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { api, apiDownload, type BundleCheck, type CustomBundle, type LangText } from '../api/client'
import { bundleForm, type PendingBundle } from '../api/bundleUpload'
import { BundleDrop, CheckReport } from '../components/BundleDrop'
import { PageTitle } from '../components/Layout'
import { LmsPreview, TextKeys } from '../components/LmsPreview'
import { Drawer, DrawerCancel, Empty, FormSection, SaveButtons, SearchBox, Spinner } from '../components/ui'
import { BulkBar, DeleteDialog, RowMenu, SelectAllCell, SelectCell } from '../components/list'
import { useEditorUrl, useSelection } from '../hooks/useListActions'
import { useData } from '../hooks/useData'
import { useLangs } from '../hooks/useLangs'
import { useDirtyState } from '../hooks/useDirty'
import { useUrlState } from '../hooks/useUrlState'
import { copyLink, openRow, plural } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'

const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
const HINT = 'Needs a manifest.json (id, version, name) and the page it names, usually index.html. Up to 30 MB of web files.'

/** The picked files, checked on the server the moment they're picked; nothing is saved. */
function useCheckedPick() {
  const [pending, setPending] = useState<PendingBundle | null>(null)
  const [check, setCheck] = useState<BundleCheck | null>(null)
  const [checking, setChecking] = useState(false)
  const latest = useRef<PendingBundle | null>(null)
  const pick = (p: PendingBundle | null) => {
    latest.current = p
    setPending(p)
    setCheck(null)
    if (!p) return
    setChecking(true)
    api<BundleCheck>('/cms/custom-bundles/check/', { method: 'POST', body: bundleForm(p) })
      .then((r) => latest.current === p && setCheck(r))
      .catch((x) => latest.current === p && setCheck({ valid: false, errors: [{ code: 'B0', message: (x as Error).message }], warnings: [], info: [], manifest: null }))
      .finally(() => latest.current === p && setChecking(false))
  }
  return { pending, pick, check, checking }
}

export default function Bundles() {
  const canWrite = useCan('content', true)
  const { data, error, reload } = useData<CustomBundle[]>('/cms/custom-bundles/')
  const [q, setQ] = useUrlState<string>('q', '')
  const [open, setOpen] = useState<number | 'new' | null>(null)
  const openRow_ = useCallback((b: CustomBundle | null) => setOpen(b ? b.id : null), [])
  const openNew_ = useCallback(() => setOpen('new'), [])
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (data ?? []).filter((b) => !t || `${b.name} ${b.manifest_id} ${b.description} ${b.tags.join(' ')}`.toLowerCase().includes(t))
  }, [data, q])
  const toast = useToast()
  const [deleting, setDeleting] = useState<number[] | null>(null)
  const sel = useSelection(rows.map((b) => b.id))
  useEditorUrl({ base: '/bundles', rows: data, current: open, open: openRow_, openNew: canWrite ? openNew_ : undefined })

  return (
    <>
      <PageTitle desc="Reusable activity templates. Upload a bundle once, then make many activities from it, each with its own topic, text and content.">Bundles</PageTitle>
      <div className="page-head">
        <SearchBox value={q} onChange={setQ} placeholder="Search bundles" />
        <div className="row" style={{ gap: 8 }}>
          {canWrite ? (
            <button className="btn" onClick={() => setOpen('new')}>
              <Plus size={17} /> Upload bundle
            </button>
          ) : null}
        </div>
      </div>
      {canWrite ? <BulkBar count={sel.count} noun={['bundle', 'bundles']} onClear={sel.clear} onDelete={() => setDeleting(sel.ids)} /> : null}
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty
            icon={<Package size={30} />}
            title="No bundles yet. Upload a .zip with a manifest.json."
            action={canWrite ? <button className="btn" onClick={() => setOpen('new')}><Plus size={16} /> Upload bundle</button> : undefined}
          />
        ) : rows.length === 0 ? (
          <Empty icon={<Package size={30} />} title="No bundles match" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {canWrite ? <SelectAllCell sel={sel} /> : null}
                  <th>Bundle</th>
                  <th className="hide-sm">Version</th>
                  <th className="hide-sm" style={{ textAlign: 'right' }}>Used by</th>
                  <th className="hide-sm">Size</th>
                  <th>Updated</th>
                  <th className="menu-cell"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id} {...openRow(() => setOpen(b.id))} aria-selected={sel.has(b.id) || undefined}>
                    {canWrite ? <SelectCell sel={sel} id={b.id} label={b.name} /> : null}
                    <td>
                      <div style={{ fontWeight: 600 }}>{b.name}</div>
                      <div className="small muted">
                        <span className="mono">{b.manifest_id}</span>
                        {b.tags.length ? ` · ${b.tags.join(', ')}` : ''}
                        {b.scoring?.type === 'points' ? ` · scores in ${b.scoring.label}${b.scoring.leaderboard ? ', leaderboard' : ''}` : ''}
                      </div>
                    </td>
                    <td className="hide-sm mono">v{b.version}</td>
                    <td className="hide-sm num" style={{ textAlign: 'right' }}>{plural(b.activity_count, 'activity', 'activities')}</td>
                    <td className="hide-sm">{plural(b.files, 'file')} · {size(b.size)}</td>
                    <td className="small muted">{new Date(b.updated).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                    <RowMenu
                      label={b.name}
                      items={[
                        { label: canWrite ? 'Edit' : 'View', icon: Pencil, onClick: () => setOpen(b.id) },
                        { label: `Download v${b.version}`, icon: Download, onClick: () => apiDownload(`/cms/custom-bundles/${b.id}/?download=1`, `${b.manifest_id}-v${b.version}.zip`) },
                        { label: 'Copy link', icon: Link2, onClick: () => copyLink(`/bundles/${b.uid}/edit`, toast) },
                        ...(canWrite
                          ? [
                              'sep' as const,
                              {
                                label: 'Delete',
                                icon: Trash2,
                                danger: true,
                                onClick: () => setDeleting([b.id]),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {deleting ? (
        <DeleteDialog
          kind="custom-bundle"
          ids={deleting}
          noun={['bundle', 'bundles']}
          path={(id) => `/cms/custom-bundles/${id}/`}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            sel.clear()
            reload()
          }}
        />
      ) : null}
      {open === 'new' ? (
        <NewBundle
          onClose={() => setOpen(null)}
          onCreated={(b) => {
            reload()
            setOpen(b.id)
          }}
          onOpen={(id) => setOpen(id)}
        />
      ) : null}
      {typeof open === 'number' ? <BundleForm key={open} id={open} readOnly={!canWrite} onClose={() => setOpen(null)} onChanged={reload} /> : null}
    </>
  )
}

function NewBundle({ onClose, onCreated, onOpen }: { onClose: () => void; onCreated: (b: CustomBundle) => void; onOpen: (id: number) => void }) {
  const toast = useToast()
  const { pending, pick, check, checking } = useCheckedPick()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const exists = check?.existing
  const canSave = !!pending && !!check?.valid && !exists && !checking && !busy

  const save = async () => {
    if (!pending || !canSave) return
    setBusy(true)
    setErr(null)
    try {
      const b = await api<CustomBundle>('/cms/custom-bundles/', { method: 'POST', body: bundleForm(pending) })
      toast(`${b.name} added to the catalog`)
      onCreated(b)
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      title="Upload a bundle"
      onClose={onClose}
      dirty={!!pending}
      onSave={canSave ? save : undefined}
      error={err ?? (exists ? `“${exists.name}” already uses this id. Open it to upload a new version.` : pending && check && !check.valid ? 'Fix the problems below, then pick the files again.' : null)}
      footer={
        <>
          <DrawerCancel />
          <button className="btn" disabled={!canSave} onClick={save}>{busy ? 'Uploading…' : 'Add to catalog'}</button>
        </>
      }
    >
      <FormSection title="Files" desc="A bundle is a folder of web files with a manifest.json. The server checks it the moment you pick it; nothing is saved until you add it.">
        <BundleDrop pending={pending} onPick={pick} hint={HINT} />
        <CheckReport check={check} checking={checking} />
        {exists ? (
          <button type="button" className="btn outline sm" style={{ alignSelf: 'flex-start' }} onClick={() => onOpen(exists.id)}>
            Open {exists.name} v{exists.version}
          </button>
        ) : null}
      </FormSection>
    </Drawer>
  )
}

function BundleForm({ id, readOnly, onClose, onChanged }: { id: number; readOnly: boolean; onClose: () => void; onChanged: () => void }) {
  const { data: b, error, reload } = useData<CustomBundle>(`/cms/custom-bundles/${id}/`)
  if (error) return <Drawer title="Bundle" onClose={onClose}><div className="error-box">{error}</div></Drawer>
  if (!b) return <Drawer title="Bundle" onClose={onClose}><Spinner /></Drawer>
  // A new key per save, so the form starts from what the server now holds.
  return <BundleFormBody key={`${b.version}-${b.updated}`} b={b} readOnly={readOnly} onClose={onClose} onChanged={onChanged} reload={reload} />
}

function BundleFormBody({ b, readOnly, onClose, onChanged, reload }: { b: CustomBundle; readOnly: boolean; onClose: () => void; onChanged: () => void; reload: () => void }) {
  const id = b.id
  const toast = useToast()
  const langs = useLangs()
  const [text, setText] = useState<LangText>(() => b.text ?? {})
  const { dirty: textDirty, markClean } = useDirtyState(text)
  const { pending, pick, check, checking } = useCheckedPick()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const m = b.manifest
  const versionOk = !check?.manifest || check.manifest.id === b.manifest_id
  const canSave = !busy && (textDirty || (!!pending && !!check?.valid && versionOk && !checking))
  const save = async (close = false) => {
    if (!canSave) return
    if (pending && b.activity_count && !window.confirm(`${plural(b.activity_count, 'activity', 'activities')} use this bundle. They all move to the new version. Continue?`)) return
    setBusy(true)
    setErr(null)
    try {
      if (textDirty) {
        await api(`/cms/custom-bundles/${id}/`, { method: 'PATCH', body: { text } })
        markClean(text)
      }
      if (pending) {
        const r = await api<CustomBundle>(`/cms/custom-bundles/${id}/upload/`, { method: 'POST', body: bundleForm(pending) })
        pick(null)
        toast(`Now on v${r.version}`)
      } else toast('Bundle saved')
      onChanged()
      if (close) onClose()
      else reload()
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const discard = () => {
    setText(b.text ?? {})
    pick(null)
    setErr(null)
  }

  return (
    <Drawer
      title={b.name}
      ident={b.manifest_id}
      onClose={onClose}
      readOnly={readOnly}
      dirty={textDirty || !!pending}
      onSave={canSave ? () => save(false) : undefined}
      error={err ?? (pending && check && !check.valid ? 'Fix the problems in the new version first.' : !versionOk ? `This upload is “${check?.manifest?.id}”, not “${b.manifest_id}”. Upload it as a new bundle.` : null)}
      footer={
        <SaveButtons isNew={false} busy={busy} canSave={canSave} onSave={save} onDiscard={discard} noun="bundle" />
      }
      aside={
        <LmsPreview title={b.name} url={b.url} bundleText={text} activityText={m?.sampleData?.text} payload={m?.sampleData?.payload ?? {}} languages={langs} sampleNote={m?.sampleData ? "Playing the bundle's sample data." : 'This bundle has no sample data; it plays with empty content.'} />
      }
    >
      <div>
        <div className="stack" style={{ gap: 18, minWidth: 0 }}>
          <FormSection title="About" desc="From the bundle's manifest.json. Upload a new version to change it.">
            {b.description ? <p style={{ margin: 0 }}>{b.description}</p> : <span className="small muted">No description.</span>}
            <div className="small muted">
              Text keys for activities: {m?.activityTranslationKeys?.length ? <span className="mono">{m.activityTranslationKeys.join(', ')}</span> : 'none'}
              <br />
              Content fields: {Object.keys(m?.payloadSchema?.properties ?? {}).length ? <span className="mono">{Object.keys(m?.payloadSchema?.properties ?? {}).join(', ')}</span> : 'none'}
            </div>
          </FormSection>

          <FormSection title="Shared text" desc="Words every activity using this bundle shows, like button labels. Translate them once here; an activity can override any of them.">
            <TextKeys keys={m?.bundleTranslationKeys ?? []} value={text} onChange={setText} languages={langs} placeholders={m?.sampleData?.text} readOnly={readOnly} />
          </FormSection>

          {!readOnly ? (
            <FormSection title="Upload a new version" desc={`Same id (${b.manifest_id}) and a higher version than v${b.version} in manifest.json. Learners get it on their next refresh.`}>
              <BundleDrop pending={pending} onPick={pick} hint={HINT} />
              <CheckReport check={check} checking={checking} />
            </FormSection>
          ) : null}

          <FormSection title={`Used by · ${b.activity_count}`} desc="Make an activity from this bundle in Activities → New activity → Custom bundle.">
            {b.linked_activities?.length ? (
              <ul className="file-list">{b.linked_activities.map((a) => <li key={a.id}>{a.title}</li>)}</ul>
            ) : (
              <span className="small muted">No activities use it yet.</span>
            )}
          </FormSection>

          <FormSection title="Details">
            <dl className="meta">
              <div><dt>Id</dt><dd className="mono">{b.manifest_id}</dd></div>
              <div><dt>Version</dt><dd className="mono">v{b.version}</dd></div>
              <div><dt>Files</dt><dd>{plural(b.files, 'file')} · {size(b.size)}</dd></div>
              <div><dt>Used by</dt><dd>{plural(b.activity_count, 'activity', 'activities')}</dd></div>
              <div><dt>Updated</dt><dd>{new Date(b.updated).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}{b.updated_by_name ? ` · ${b.updated_by_name}` : ''}</dd></div>
            </dl>
            <button type="button" className="btn ghost sm" onClick={() => apiDownload(`/cms/custom-bundles/${id}/?download=1`, `${b.manifest_id}-v${b.version}.zip`)}>
              <Download size={15} /> Download v{b.version}
            </button>
          </FormSection>
        </div>
      </div>
    </Drawer>
  )
}
