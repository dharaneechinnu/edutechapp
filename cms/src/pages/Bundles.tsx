import { Copy, Download, Package, Plus, Sparkles } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { api, apiDownload, type BundleCheck, type CustomBundle, type LangText } from '../api/client'
import { bundleForm, type PendingBundle } from '../api/bundleUpload'
import { BundleDrop, CheckReport } from '../components/BundleDrop'
import { PageTitle } from '../components/Layout'
import { LmsPreview, TextKeys } from '../components/LmsPreview'
import { Confirm, Drawer, DrawerCancel, Empty, Field, FormSection, SaveButtons, SearchBox, Spinner } from '../components/ui'
import { LEVELS, STYLES, bundlePrompt } from '../config/bundlePrompt'
import { useData } from '../hooks/useData'
import { useLangs } from '../hooks/useLangs'
import { useDirtyState } from '../hooks/useDirty'
import { useUrlState } from '../hooks/useUrlState'
import { openRow, plural } from '../lib/utils'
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
  const [open, setOpen] = useState<number | 'new' | 'prompt' | null>(null)
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (data ?? []).filter((b) => !t || `${b.name} ${b.manifest_id} ${b.description} ${b.tags.join(' ')}`.toLowerCase().includes(t))
  }, [data, q])

  return (
    <>
      <PageTitle desc="Reusable activity templates. Upload a bundle once, then make many activities from it, each with its own topic, text and content.">Bundles</PageTitle>
      <div className="page-head">
        <SearchBox value={q} onChange={setQ} placeholder="Search bundles" />
        <div className="row" style={{ gap: 8 }}>
          <button className="btn outline" onClick={() => setOpen('prompt')}>
            <Sparkles size={17} /> Make one with AI
          </button>
          {canWrite ? (
            <button className="btn" onClick={() => setOpen('new')}>
              <Plus size={17} /> Upload bundle
            </button>
          ) : null}
        </div>
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty
            icon={<Package size={30} />}
            title="No bundles yet. Make one with AI, or upload a .zip with a manifest.json."
            action={canWrite ? <button className="btn" onClick={() => setOpen('new')}><Plus size={16} /> Upload bundle</button> : undefined}
          />
        ) : rows.length === 0 ? (
          <Empty icon={<Package size={30} />} title="No bundles match" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Bundle</th>
                  <th className="hide-sm">Version</th>
                  <th className="hide-sm" style={{ textAlign: 'right' }}>Used by</th>
                  <th className="hide-sm">Size</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id} {...openRow(() => setOpen(b.id))}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{b.name}</div>
                      <div className="small muted">
                        <span className="mono">{b.manifest_id}</span>
                        {b.tags.length ? ` · ${b.tags.join(', ')}` : ''}
                      </div>
                    </td>
                    <td className="hide-sm mono">v{b.version}</td>
                    <td className="hide-sm num" style={{ textAlign: 'right' }}>{plural(b.activity_count, 'activity', 'activities')}</td>
                    <td className="hide-sm">{plural(b.files, 'file')} · {size(b.size)}</td>
                    <td className="small muted">{new Date(b.updated).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {open === 'prompt' ? <PromptDrawer onClose={() => setOpen(null)} onUpload={canWrite ? () => setOpen('new') : undefined} /> : null}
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
  const [confirm, setConfirm] = useState(false)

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
  const remove = async () => {
    try {
      await api(`/cms/custom-bundles/${id}/`, { method: 'DELETE' })
      toast('Bundle deleted')
      onChanged()
      onClose()
    } catch (x) {
      setConfirm(false)
      setErr((x as Error).message)
    }
  }

  return (
    <Drawer
      title={b.name}
      onClose={onClose}
      readOnly={readOnly}
      dirty={textDirty || !!pending}
      onSave={canSave ? () => save(false) : undefined}
      error={err ?? (pending && check && !check.valid ? 'Fix the problems in the new version first.' : !versionOk ? `This upload is “${check?.manifest?.id}”, not “${b.manifest_id}”. Upload it as a new bundle.` : null)}
      footer={
<SaveButtons isNew={false} busy={busy} canSave={canSave} onSave={save} onDelete={() => setConfirm(true)} noun="bundle" />
      }
      aside={
        <div className="card panel">
          <div className="panel-head"><h3>Details</h3></div>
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
        </div>
      }
    >
      <div className="bundle">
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
        </div>
        <LmsPreview url={b.url} bundleText={text} activityText={m?.sampleData?.text} payload={m?.sampleData?.payload ?? {}} languages={langs} sampleNote={m?.sampleData ? "Playing the bundle's sample data." : 'This bundle has no sample data; it plays with empty content.'} />
      </div>
      {confirm ? <Confirm title={`Delete ${b.name}?`} text="Its files are removed. Bundles used by an activity can't be deleted." onYes={remove} onNo={() => setConfirm(false)} /> : null}
    </Drawer>
  )
}

/** Write a prompt for any AI tool that makes a bundle passing our checks, for the teacher's topic. */
function PromptDrawer({ onClose, onUpload }: { onClose: () => void; onUpload?: () => void }) {
  const toast = useToast()
  const langs = useLangs()
  const [topic, setTopic] = useState('')
  const [subject, setSubject] = useState('')
  const [level, setLevel] = useState<string>('Class 6–8')
  const [style, setStyle] = useState<string>('quiz')
  const [describe, setDescribe] = useState('')
  const [items, setItems] = useState(6)
  const [reusable, setReusable] = useState(true)
  const [chosen, setChosen] = useState<string[]>(['en'])
  const languages = langs.filter((l) => chosen.includes(l.code))
  const prompt = bundlePrompt({ topic, subject, level, style, describe, items, languages, reusable })

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      toast('Prompt copied. Paste it into Claude, ChatGPT or Gemini.')
    } catch {
      toast("Couldn't copy. Select the text and copy it yourself.")
    }
  }

  return (
    <Drawer title="Make a bundle with AI" onClose={onClose} footer={<><DrawerCancel label="Close" />{onUpload ? <button className="btn outline" onClick={onUpload}>I have the files: upload</button> : null}<button className="btn" onClick={copy}><Copy size={16} /> Copy prompt</button></>}>
      <FormSection title="1. Describe the activity" desc="The prompt asks the AI for the four files of a bundle that passes the upload check.">
        <Field label="Topic" hint="What learners practise, e.g. Parts of a plant, Photosynthesis, Newton's laws, SQL joins">
          <input className="input" value={topic} maxLength={160} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Parts of a plant" />
        </Field>
        <div className="grid grid-2">
          <Field label="Subject (optional)">
            <input className="input" value={subject} maxLength={80} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Science" />
          </Field>
          <Field label="Learners">
            <select className="select" value={level} onChange={(e) => setLevel(e.target.value)}>
              {LEVELS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </Field>
        </div>
        <div className="grid grid-2">
          <Field label="Kind of game">
            <select className="select" value={style} onChange={(e) => setStyle(e.target.value)}>
              {STYLES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Field>
          <Field label="Number of items" hint="Questions, cards or steps">
            <input className="input num" type="number" min={3} max={30} value={items} onChange={(e) => setItems(Math.min(30, Math.max(3, Number(e.target.value) || 3)))} />
          </Field>
        </div>
        <Field label={style === 'other' ? 'Describe the game' : 'Anything else (optional)'} hint="e.g. a space theme, show a hint button, use Indian examples">
          <textarea className="input" rows={2} value={describe} maxLength={600} onChange={(e) => setDescribe(e.target.value)} />
        </Field>
        <Field label="Languages" hint="The AI writes every word in each one">
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
            {langs.map((l) => (
              <label key={l.code} className="row" style={{ gap: 6 }}>
                <input type="checkbox" checked={chosen.includes(l.code)} disabled={l.code === 'en'} onChange={(e) => setChosen((c) => (e.target.checked ? [...c, l.code] : c.filter((x) => x !== l.code)))} />
                {l.name}
              </label>
            ))}
          </div>
        </Field>
        <label className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
          <input type="checkbox" checked={reusable} onChange={(e) => setReusable(e.target.checked)} style={{ marginTop: 4 }} />
          <span>
            <b>Reusable for any topic</b>
            <span className="small muted" style={{ display: 'block' }}>
              The game reads its questions from the CMS, so you can upload it once and make activities on other topics by changing only the content. Recommended.
            </span>
          </span>
        </label>
      </FormSection>
      <FormSection title="2. Copy the prompt" desc="Paste it into any AI tool. Save the four files it gives you into one folder.">
        <textarea className="input mono small" rows={16} readOnly value={prompt} aria-label="Prompt for the AI" onFocus={(e) => e.target.select()} />
      </FormSection>
      <FormSection title="3. Upload the folder" desc="Bundles → Upload bundle, pick the folder (or a .zip of it). The check says if anything needs fixing; paste its messages back to the AI to fix them.">
        <span className="small muted">Then make activities from it in Activities → New activity → Custom bundle.</span>
      </FormSection>
    </Drawer>
  )
}
