import { Download, FolderOpen, Moon, RotateCcw, Sun, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { apiDownload, type BundleInfo } from '../api/client'
import type { PendingBundle } from '../api/bundleUpload'

const MAX = 30 * 1024 * 1024
const SANDBOX = 'allow-scripts allow-forms allow-modals allow-pointer-lock'
const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

/** Read a dropped folder (Chrome, Edge, Safari, Firefox) into files with their paths. */
async function readDrop(items: DataTransferItemList): Promise<{ file: File; path: string }[]> {
  const out: { file: File; path: string }[] = []
  const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej))
      out.push({ file, path: prefix + entry.name })
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader()
      let batch: FileSystemEntry[] = []
      do {
        batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej))
        for (const e of batch) await walk(e, `${prefix}${entry.name}/`)
      } while (batch.length)
    }
  }
  const entries = [...items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[]
  for (const e of entries) await walk(e, '')
  return out
}

/** Same rule as the server: index.html at the top, or inside one shared top folder. */
function hasEntry(paths: string[]) {
  if (paths.includes('index.html')) return true
  const tops = new Set(paths.map((p) => p.split('/')[0]))
  return tops.size === 1 && paths.every((p) => p.includes('/')) && paths.some((p) => p.split('/').slice(1).join('/') === 'index.html')
}

type Event = { at: string; text: string; kind: 'ok' | 'err' | 'info' }

export function BundleEditor({
  exerciseId,
  bundle,
  pending,
  onPending,
  readOnly,
}: {
  exerciseId?: number
  bundle: BundleInfo | null | undefined
  pending: PendingBundle | null
  onPending: (p: PendingBundle | null) => void
  readOnly?: boolean
}) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [run, setRun] = useState(0)
  const [events, setEvents] = useState<Event[]>([])
  const [dragging, setDragging] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  const zipInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const filesInput = useRef<HTMLInputElement>(null)

  // What the activity tells the app, shown under the preview so editors can check it.
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow || typeof e.data !== 'string') return
      let m: { source?: string; type?: string; value?: number; score?: number; total?: number; seconds?: number; text?: string }
      try {
        m = JSON.parse(e.data)
      } catch {
        return
      }
      if (m.source !== 'curiomate') return
      const text =
        m.type === 'complete' ? `Finished: ${m.score}/${m.total} in ${m.seconds}s. The app shows the result and gives XP.`
        : m.type === 'progress' ? `Progress ${Math.round((m.value ?? 0) * 100)}%`
        : m.type === 'ready' ? 'Ready'
        : m.type === 'close' ? 'Asked to close'
        : m.type === 'error' ? `Error: ${m.text}`
        : `Log: ${m.text}`
      const kind = m.type === 'complete' ? 'ok' : m.type === 'error' ? 'err' : 'info'
      setEvents((x) => [{ at: new Date().toLocaleTimeString(), text, kind } as Event, ...x].slice(0, 30))
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])

  const pickFiles = (list: { file: File; path: string }[]) => {
    if (!list.length) return
    const zip = list.length === 1 && /\.zip$/i.test(list[0].file.name) ? list[0].file : null
    onPending(zip ? { kind: 'zip', file: zip } : { kind: 'files', files: list })
  }

  const pendingInfo = useMemo(() => {
    if (!pending) return null
    if (pending.kind === 'zip') return { label: pending.file.name, total: pending.file.size, ok: true }
    const total = pending.files.reduce((n, f) => n + f.file.size, 0)
    return { label: `${pending.files.length} files`, total, ok: hasEntry(pending.files.map((f) => f.path)) }
  }, [pending])

  return (
    <div className="bundle">
      <div className="stack" style={{ gap: 12, minWidth: 0 }}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <b>Files</b>
          {bundle ? (
            <span className="small muted">
              Saved v{bundle.version} · {bundle.files} files · {size(bundle.size)}
            </span>
          ) : (
            <span className="small muted">Not uploaded yet</span>
          )}
        </div>

        <>
            <div
              className={`dropzone ${dragging ? 'over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={async (e) => {
                e.preventDefault()
                setDragging(false)
                if (readOnly) return
                pickFiles(await readDrop(e.dataTransfer.items))
              }}
            >
              <FolderOpen size={26} />
              <b>Drop a .zip, a folder or files here</b>
              <span className="small muted">Needs an index.html. Up to 30 MB: HTML, CSS, JS, JSON, images, fonts, audio, video.</span>
              {!readOnly ? (
                <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button type="button" className="btn outline sm" onClick={() => zipInput.current?.click()}>Choose .zip</button>
                  <button type="button" className="btn outline sm" onClick={() => folderInput.current?.click()}>Choose folder</button>
                  <button type="button" className="btn outline sm" onClick={() => filesInput.current?.click()}>Choose files</button>
                </div>
              ) : null}
              <input ref={zipInput} type="file" accept=".zip,application/zip" hidden onChange={(e) => e.target.files?.[0] && pickFiles([{ file: e.target.files[0], path: e.target.files[0].name }])} />
              <input ref={folderInput} type="file" hidden multiple {...{ webkitdirectory: '' }} onChange={(e) => pickFiles([...(e.target.files ?? [])].map((f) => ({ file: f, path: f.webkitRelativePath || f.name })))} />
              <input ref={filesInput} type="file" hidden multiple onChange={(e) => pickFiles([...(e.target.files ?? [])].map((f) => ({ file: f, path: f.name })))} />
            </div>
            {pendingInfo ? (
              <div className={`box ${pendingInfo.ok && pendingInfo.total <= MAX ? '' : 'warn'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <div className="grow">
                  <b>Ready to upload:</b> {pendingInfo.label} · {size(pendingInfo.total)}
                  <div className="small muted">
                    {!pendingInfo.ok ? 'No index.html found at the top. The app needs one to start.' : pendingInfo.total > MAX ? 'Over 30 MB. Make images and videos smaller.' : 'Uploads when you save. The server checks every file first.'}
                  </div>
                </div>
                <button type="button" className="icon-btn" onClick={() => onPending(null)} aria-label="Don't upload these">
                  <X size={16} />
                </button>
              </div>
            ) : null}
            {bundle ? (
              <details className="more">
                <summary>Files in v{bundle.version} ({bundle.files})</summary>
                <ul className="file-list mono small">
                  {bundle.paths.map((p) => <li key={p}>{p}</li>)}
                  {bundle.files > bundle.paths.length ? <li className="muted">and {bundle.files - bundle.paths.length} more</li> : null}
                </ul>
              </details>
            ) : null}
        </>
        {bundle && exerciseId ? (
          <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => apiDownload(`/cms/exercises/${exerciseId}/bundle/?download=1`, `activity-v${bundle.version}.zip`)}>
            <Download size={15} /> Download v{bundle.version} as .zip
          </button>
        ) : null}
      </div>

      <div className="bundle-preview">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <span className="section-title">Preview</span>
          <div className="row" style={{ gap: 2 }}>
            <button type="button" className="icon-btn" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={`Preview in ${theme === 'light' ? 'dark' : 'light'} mode`} title="Light / dark">
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            <button type="button" className="icon-btn" onClick={() => (setRun((n) => n + 1), setEvents([]))} aria-label="Restart the activity" title="Restart">
              <RotateCcw size={16} />
            </button>
          </div>
        </div>
        <div className="phone">
          <div className="phone-screen" style={{ background: theme === 'dark' ? '#0b1220' : '#fff' }}>
            {bundle && !pending ? (
              <iframe key={`url${run}${bundle.version}${theme}`} ref={frame} title="Activity preview" sandbox={SANDBOX} src={`${bundle.url}#cm_name=Preview&cm_theme=${theme}`} />
            ) : (
              <div className="phone-empty small muted">{pending ? 'Save to upload, then it plays here.' : 'Upload files to see them here.'}</div>
            )}
          </div>
        </div>
        <div className="events" aria-live="polite">
          <div className="small muted" style={{ fontWeight: 600 }}>What the activity tells the app</div>
          {events.length ? (
            events.map((e, i) => (
              <div key={i} className={`event ${e.kind}`}>
                <span className="mono">{e.at}</span> {e.text}
              </div>
            ))
          ) : (
            <div className="small muted">Nothing yet. Play it above.</div>
          )}
        </div>
      </div>
    </div>
  )
}
