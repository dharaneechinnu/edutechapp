import { AlertTriangle, CheckCircle2, FolderOpen, Info, X, XCircle } from 'lucide-react'
import { useRef, useState } from 'react'
import type { PendingBundle } from '../api/bundleUpload'
import type { BundleCheck } from '../api/client'
import { readDrop } from '../lib/readDrop'

const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

/** Drop or choose a bundle: a .zip, a folder, or loose files. */
export function BundleDrop({ pending, onPick, hint, disabled }: { pending: PendingBundle | null; onPick: (p: PendingBundle | null) => void; hint: string; disabled?: boolean }) {
  const [over, setOver] = useState(false)
  const zip = useRef<HTMLInputElement>(null)
  const folder = useRef<HTMLInputElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const pick = (list: { file: File; path: string }[]) => {
    if (!list.length) return
    const z = list.length === 1 && /\.zip$/i.test(list[0].file.name) ? list[0].file : null
    onPick(z ? { kind: 'zip', file: z } : { kind: 'files', files: list })
  }
  const label = !pending ? null : pending.kind === 'zip' ? `${pending.file.name} · ${size(pending.file.size)}` : `${pending.files.length} files · ${size(pending.files.reduce((n, f) => n + f.file.size, 0))}`
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div
        className={`dropzone ${over ? 'over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={async (e) => {
          e.preventDefault()
          setOver(false)
          if (!disabled) pick(await readDrop(e.dataTransfer.items))
        }}
      >
        <FolderOpen size={26} aria-hidden />
        <b>Drop a .zip, a folder or files here</b>
        <span className="small muted">{hint}</span>
        {!disabled ? (
          <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" className="btn outline sm" onClick={() => zip.current?.click()}>Choose .zip</button>
            <button type="button" className="btn outline sm" onClick={() => folder.current?.click()}>Choose folder</button>
            <button type="button" className="btn outline sm" onClick={() => files.current?.click()}>Choose files</button>
          </div>
        ) : null}
        <input ref={zip} type="file" accept=".zip,application/zip" hidden onChange={(e) => e.target.files?.[0] && pick([{ file: e.target.files[0], path: e.target.files[0].name }])} />
        <input ref={folder} type="file" hidden multiple {...{ webkitdirectory: '' }} onChange={(e) => pick([...(e.target.files ?? [])].map((f) => ({ file: f, path: f.webkitRelativePath || f.name })))} />
        <input ref={files} type="file" hidden multiple onChange={(e) => pick([...(e.target.files ?? [])].map((f) => ({ file: f, path: f.name })))} />
      </div>
      {label ? (
        <div className="box" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <div className="grow">
            <b>Picked:</b> {label}
          </div>
          <button type="button" className="icon-btn" onClick={() => onPick(null)} aria-label="Remove the picked files">
            <X size={16} />
          </button>
        </div>
      ) : null}
    </div>
  )
}

/** What the server's check found: errors stop the upload, warnings and tips don't. */
export function CheckReport({ check, checking }: { check: BundleCheck | null; checking?: boolean }) {
  if (checking) return <div className="small muted">Checking the files…</div>
  if (!check) return null
  const groups = [
    { items: check.errors, icon: <XCircle size={15} aria-hidden />, label: 'Must fix', cls: 'err' },
    { items: check.warnings, icon: <AlertTriangle size={15} aria-hidden />, label: 'Should fix', cls: 'warn' },
    { items: check.info, icon: <Info size={15} aria-hidden />, label: 'Tips', cls: 'info' },
  ]
  return (
    <div className="stack" style={{ gap: 8 }} aria-live="polite">
      <div className={`box ${check.valid ? '' : 'warn'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {check.valid ? <CheckCircle2 size={18} aria-hidden /> : <XCircle size={18} aria-hidden />}
        <b>{check.valid ? 'Passed the check' : `Can't upload yet: ${check.errors.length} to fix`}</b>
        {check.manifest ? (
          <span className="small muted">
            {check.manifest.name} · {check.manifest.id} · v{check.manifest.version}
          </span>
        ) : null}
      </div>
      {groups.map((g) =>
        g.items.length ? (
          <details key={g.label} className="more" open={g.cls === 'err'}>
            <summary>
              {g.label} ({g.items.length})
            </summary>
            <ul className="file-list small">
              {g.items.map((it, i) => (
                <li key={i} className={`check-${g.cls}`}>
                  {g.icon} <span className="mono">{it.code}</span> {it.message}
                </li>
              ))}
            </ul>
          </details>
        ) : null,
      )}
    </div>
  )
}
