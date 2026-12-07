import { Eye, ImagePlus, Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { api, apiImage, type CertDesign, type CertField } from '../api/client'
import { CERT_FIELDS, SAMPLE_TEXT } from '../config/certLook'
import { useDirty } from '../hooks/useDirty'
import { useToast } from '../lib/toast'
import { Confirm, Drawer, DrawerCancel, Field, Seg } from './ui'

const newField = (key: CertField['key']): CertField => ({ key, x: 50, y: 50, size: key === 'name' ? 4.5 : 1.8, color: '#101828', align: 'center', font: 'sans', bold: key === 'name' })

/** Upload a certificate design and drag the learner's name, course, date and ID onto it. */
export function CertDesigner({ initial, onClose, onSaved, readOnly }: { initial: Partial<CertDesign>; onClose: () => void; onSaved: () => void; readOnly?: boolean }) {
  const toast = useToast()
  const [d, setD] = useState<Partial<CertDesign>>(structuredClone(initial))
  const [file, setFile] = useState<File | null>(null)
  const [bg, setBg] = useState<string | null>(initial.background ?? null)
  const [sel, setSel] = useState<CertField['key']>('name')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const dirty = useDirty(d) || !!file
  const box = useRef<HTMLDivElement>(null)
  const layout = d.layout ?? []
  const field = layout.find((f) => f.key === sel)
  const setField = (key: CertField['key'], patch: Partial<CertField>) => setD((x) => ({ ...x, layout: (x.layout ?? []).map((f) => (f.key === key ? { ...f, ...patch } : f)) }))
  const isNew = !d.id

  // Drag a field: positions are % of the design, so they work at any image size.
  const drag = (key: CertField['key']) => (e: React.PointerEvent) => {
    if (readOnly || !box.current) return
    e.preventDefault()
    setSel(key)
    const rect = box.current.getBoundingClientRect()
    const move = (ev: PointerEvent) => {
      const x = Math.min(100, Math.max(0, ((ev.clientX - rect.left) / rect.width) * 100))
      const y = Math.min(100, Math.max(0, ((ev.clientY - rect.top) / rect.height) * 100))
      setField(key, { x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2 })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  // Arrow keys nudge the selected field (Shift = bigger steps).
  const nudge = (e: React.KeyboardEvent) => {
    if (!field || readOnly) return
    const step = e.shiftKey ? 2 : 0.5
    const d2 = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!d2) return
    e.preventDefault()
    setField(field.key, { x: Math.min(100, Math.max(0, field.x + d2[0])), y: Math.min(100, Math.max(0, field.y + d2[1])) })
  }

  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      let body: unknown = { name: d.name, layout }
      if (file) {
        const fd = new FormData()
        fd.append('name', d.name ?? '')
        fd.append('layout', JSON.stringify(layout))
        fd.append('background', file)
        body = fd
      }
      await api(isNew ? '/cms/certificate-designs/' : `/cms/certificate-designs/${d.id}/`, { method: isNew ? 'POST' : 'PATCH', body })
      toast(isNew ? 'Design added' : 'Design saved')
      onSaved()
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const serverPreview = async (tamil = false) => {
    if (!d.id) return setErr('Save the design once to see the exact certificate.')
    setErr(null)
    try {
      setPreview(await apiImage(`/cms/certificate-designs/${d.id}/preview/`, { layout, sample: tamil ? { name: 'அருண் குமார்' } : {} }))
    } catch (x) {
      setErr((x as Error).message)
    }
  }

  const canSave = !busy && !!d.name?.trim() && !!(bg || file) && layout.some((f) => f.key === 'name')
  const ratio = d.width && d.height ? `${d.width} / ${d.height}` : '297 / 210'
  return (
    <Drawer
      readOnly={readOnly}
      dirty={dirty}
      onSave={canSave ? save : undefined}
      title={isNew ? 'New certificate design' : d.name}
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
      <div className="grid grid-2">
        <Field label="Name" hint="Only staff see this">
          <input className="input" value={d.name ?? ''} placeholder="e.g. Classic blue, Full Stack project" onChange={(e) => setD({ ...d, name: e.target.value })} />
        </Field>
        <div className="field">
          <span>Design image</span>
          <label className="btn outline" style={{ alignSelf: 'flex-start', cursor: 'pointer' }}>
            <ImagePlus size={16} /> {bg ? 'Replace image' : 'Upload image'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (!f) return
                setFile(f)
                setBg(URL.createObjectURL(f))
                setPreview(null)
                const img = new Image()
                img.onload = () => setD((x) => ({ ...x, width: img.naturalWidth, height: img.naturalHeight }))
                img.src = URL.createObjectURL(f)
              }}
            />
          </label>
          <small>PNG or JPG, landscape A4 works best (3508×2480). Leave the spaces for name, course, date and ID empty.</small>
        </div>
      </div>

      {bg ? (
        <>
          <h3 className="section-title">Drag each field into place</h3>
          <div ref={box} className="cert-canvas" style={{ aspectRatio: ratio }} tabIndex={0} onKeyDown={nudge} aria-label="Certificate design. Arrow keys move the selected field.">
            <img src={bg} alt="" draggable={false} />
            {layout.map((f) => (
              <div
                key={f.key}
                className={`cert-field ${sel === f.key ? 'on' : ''}`}
                onPointerDown={drag(f.key)}
                style={{
                  left: `${f.x}%`,
                  top: `${f.y}%`,
                  transform: `translate(${f.align === 'center' ? '-50%' : f.align === 'right' ? '-100%' : '0'}, -50%)`,
                  fontSize: `${f.size}cqw`,
                  color: f.color,
                  fontWeight: f.bold ? 700 : 400,
                  fontFamily: f.font === 'serif' ? 'Georgia, "DejaVu Serif", serif' : 'Inter, system-ui, sans-serif',
                }}
                title={`${CERT_FIELDS[f.key]}: drag to move`}
              >
                {SAMPLE_TEXT[f.key]}
              </div>
            ))}
          </div>
          <div className="small muted">Text here is a close guide. Use the exact preview to check how the server draws it.</div>
        </>
      ) : (
        <div className="dropzone">Upload the design image to place the fields.</div>
      )}

      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        {Object.entries(CERT_FIELDS).map(([k, label]) => {
          const key = k as CertField['key']
          const on = layout.some((f) => f.key === key)
          return (
            <button
              key={k}
              type="button"
              className={`chip ${sel === key && on ? 'on' : ''}`}
              onClick={() => (on ? setSel(key) : (setD({ ...d, layout: [...layout, newField(key)] }), setSel(key)))}
            >
              {on ? null : <Plus size={13} />} {label}
            </button>
          )
        })}
      </div>

      {field ? (
        <div className="box">
          <div className="box-head">
            <b>{CERT_FIELDS[field.key]}</b>
            <span className="small muted">
              x {field.x}% · y {field.y}%
            </span>
            <div className="grow" />
            {field.key !== 'name' ? (
              <button type="button" className="icon-btn danger" aria-label={`Remove ${CERT_FIELDS[field.key]}`} onClick={() => (setD({ ...d, layout: layout.filter((f) => f.key !== field.key) }), setSel('name'))}>
                <Trash2 size={15} />
              </button>
            ) : null}
          </div>
          <div className="grid grid-2">
            <Field label={`Size · ${field.size}% of width`}>
              <input type="range" min={0.8} max={9} step={0.1} value={field.size} onChange={(e) => setField(field.key, { size: Number(e.target.value) })} />
            </Field>
            <Field label="Colour">
              <div className="row">
                <input type="color" value={field.color} onChange={(e) => setField(field.key, { color: e.target.value.toUpperCase() })} aria-label="Colour" />
                <input className="input mono" style={{ width: 110 }} value={field.color} onChange={(e) => /^#[0-9a-fA-F]{0,6}$/.test(e.target.value) && setField(field.key, { color: e.target.value })} />
              </div>
            </Field>
            <Field label="Line up from">
              <Seg value={field.align} onChange={(v) => setField(field.key, { align: v })} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }]} />
            </Field>
            <Field label="Font">
              <div className="row">
                <Seg value={field.font} onChange={(v) => setField(field.key, { font: v })} options={[{ value: 'sans', label: 'Clean' }, { value: 'serif', label: 'Classic' }]} />
                <label className="row" style={{ gap: 6, fontWeight: 600 }}>
                  <input type="checkbox" checked={field.bold} onChange={(e) => setField(field.key, { bold: e.target.checked })} /> Bold
                </label>
              </div>
            </Field>
          </div>
          <div className="small muted">Long names shrink to fit. Tamil names use a Tamil font automatically.</div>
        </div>
      ) : null}

      {!isNew ? (
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn outline sm" onClick={() => serverPreview(false)}>
            <Eye size={15} /> Exact preview
          </button>
          <button type="button" className="btn ghost sm" onClick={() => serverPreview(true)}>
            Preview with a Tamil name
          </button>
          {file ? <span className="small muted">Save first to preview the new image.</span> : null}
        </div>
      ) : null}
      {preview ? <img src={preview} alt="Exact certificate preview" className="cert-preview" /> : null}
      {d.courses?.length ? <div className="small muted">Used by: {d.courses.join(', ')}</div> : null}
      {err ? <div className="error-box">{err}</div> : null}
      {confirm ? (
        <Confirm
          title="Delete this design?"
          text="Certificates already issued keep their image."
          onNo={() => setConfirm(false)}
          onYes={async () => {
            try {
              await api(`/cms/certificate-designs/${d.id}/`, { method: 'DELETE' })
              toast('Design deleted')
              onSaved()
            } catch (x) {
              setConfirm(false)
              setErr((x as Error).message)
            }
          }}
        />
      ) : null}
    </Drawer>
  )
}
