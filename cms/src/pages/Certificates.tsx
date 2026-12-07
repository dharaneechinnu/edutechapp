import { Award, Check, ExternalLink, FileText, Plus, RotateCcw, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, type CertDesign, type CertItem, type CertRule, type CertStatus, type Options, type Page } from '../api'
import { CertDesigner } from '../components/CertDesigner'
import { Drawer, DrawerCancel, Empty, Field, SearchBox, Seg, Spinner, Switch } from '../components/ui'
import { CERT_STATUS } from '../certLook'
import { fmtDate, openRow, plural } from '../lib'
import { useToast } from '../toast'
import { useCan } from '../useSession'
import { useData } from '../useData'
import { useDirty } from '../useDirty'
import { Pager } from './Learners'
import { PageTitle } from '../components/Layout'

type Tab = 'review' | 'issued' | 'courses' | 'designs'

export default function Certificates() {
  const { data: waiting } = useData<Page<CertItem>>('/cms/certificates/?status=pending&page_size=1')
  const [tab, setTab] = useState<Tab>('review')
  const n = waiting?.count ?? 0
  return (
    <>
      <div className="page-head">
        <PageTitle>Certificates</PageTitle>
      </div>
      <p className="muted" style={{ marginTop: -8, marginBottom: 16 }}>
        Upload a design, pick it for a course, and choose how it's released. <b>Auto</b> gives the certificate as soon as a learner finishes the course. <b>Manual</b> waits for your team, with a project to check if you ask for one.
      </p>
      <div style={{ marginBottom: 16 }}>
        <Seg
          value={tab}
          onChange={setTab}
          options={[
            { value: 'review', label: <>Review{n ? <span className="count-badge">{n}</span> : null}</> },
            { value: 'issued', label: 'Issued' },
            { value: 'courses', label: 'Courses' },
            { value: 'designs', label: 'Designs' },
          ]}
        />
      </div>
      {tab === 'review' ? <Review /> : tab === 'issued' ? <Issued /> : tab === 'courses' ? <Courses /> : <Designs />}
    </>
  )
}

// ---------- review queue ----------

function Review() {
  const toast = useToast()
  const canWrite = useCan('content', true)
  const [filter, setFilter] = useState<CertStatus>('pending')
  const [page, setPage] = useState(1)
  const { data, error, reload } = useData<Page<CertItem>>(`/cms/certificates/?status=${filter}&page=${page}`)
  const [note, setNote] = useState<{ cert: CertItem; kind: 'reject' } | null>(null)
  const [busy, setBusy] = useState<number | null>(null)

  const approve = async (c: CertItem) => {
    setBusy(c.id)
    try {
      await api(`/cms/certificates/${c.id}/approve/`, { method: 'POST' })
      toast(`Certificate released to ${c.learner.name}`)
      reload()
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
        <Seg
          value={filter}
          onChange={(v) => (setFilter(v), setPage(1))}
          options={[
            { value: 'pending', label: 'Waiting for review' },
            { value: 'awaiting_project', label: 'Waiting for project' },
            { value: 'rejected', label: 'Sent back' },
          ]}
        />
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.results.length === 0 ? (
          <Empty icon={<Check size={30} />} title={filter === 'pending' ? 'Nothing to review' : filter === 'awaiting_project' ? 'Nobody is waiting to submit a project' : 'Nothing sent back'} />
        ) : (
          <div className="review-list">
            {data.results.map((c) => (
              <div key={c.id} className="review">
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <b>{c.learner.name}</b>
                    <span className="small muted">{c.learner.phone}</span>
                    <span className={`pill ${CERT_STATUS[c.status][1]}`}>{CERT_STATUS[c.status][0]}</span>
                  </div>
                  <div className="small muted">
                    {c.course_name} · finished {fmtDate(c.completed_at)}
                    {c.submitted_at ? ` · project sent ${fmtDate(c.submitted_at)}` : ''}
                  </div>
                  {c.project_url ? (
                    <a className="project-link" href={c.project_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink size={14} /> {c.project_url}
                    </a>
                  ) : null}
                  {c.project_note ? <div className="small quote">“{c.project_note}”</div> : null}
                  {c.review_note ? <div className="small muted">Your note: {c.review_note}</div> : null}
                </div>
                {canWrite && c.status !== 'rejected' ? (
                  <div className="row review-actions">
                    <button className="btn outline sm" onClick={() => setNote({ cert: c, kind: 'reject' })} disabled={busy === c.id}>
                      <Undo2 size={15} /> Send back
                    </button>
                    <button className="btn sm" onClick={() => approve(c)} disabled={busy === c.id}>
                      <Check size={15} /> {busy === c.id ? 'Releasing…' : 'Release'}
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
      {data ? <Pager page={page} count={data.count} size={25} onPage={setPage} /> : null}
      {note ? (
        <NoteDialog
          title={`Send back to ${note.cert.learner.name}?`}
          hint="Say what to fix. They see this in the app and can send the project again."
          action="Send back"
          path={`/cms/certificates/${note.cert.id}/reject/`}
          onClose={() => setNote(null)}
          onDone={() => (setNote(null), toast('Sent back with your note'), reload())}
        />
      ) : null}
    </>
  )
}

// ---------- issued ----------

function Issued() {
  const toast = useToast()
  const canWrite = useCan('content', true)
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  useEffect(() => {
    const t = setTimeout(() => (setQuery(q), setPage(1)), 300)
    return () => clearTimeout(t)
  }, [q])
  const { data, error, reload } = useData<Page<CertItem>>(`/cms/certificates/?status=issued,revoked&page=${page}${query ? `&q=${encodeURIComponent(query)}` : ''}`)
  const [revoke, setRevoke] = useState<CertItem | null>(null)
  const [busy, setBusy] = useState<number | null>(null)

  const restore = async (c: CertItem) => {
    setBusy(c.id)
    try {
      await api(`/cms/certificates/${c.id}/approve/`, { method: 'POST' })
      toast('Certificate is valid again')
      reload()
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <SearchBox value={q} onChange={setQ} placeholder="Search name or certificate ID" />
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.results.length === 0 ? (
          <Empty icon={<Award size={30} />} title={query ? 'No match' : 'No certificates issued yet'} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Learner</th>
                  <th className="hide-sm">Certificate ID</th>
                  <th className="hide-sm">Issued</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data.results.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{c.learner_name || c.learner.name}</div>
                      <div className="small muted">
                        {c.course_name}
                        <span className="show-sm"> · {c.code}</span>
                      </div>
                    </td>
                    <td className="hide-sm mono small">{c.code}</td>
                    <td className="hide-sm small">{fmtDate(c.issued_at)}</td>
                    <td>
                      <span className={`pill ${CERT_STATUS[c.status][1]}`}>{CERT_STATUS[c.status][0]}</span>
                    </td>
                    <td>
                      <div className="row" style={{ gap: 4, justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                        {c.image ? (
                          <a className="btn ghost sm" href={c.image} target="_blank" rel="noopener noreferrer" title="Open the certificate image">
                            <Award size={15} /> <span className="hide-sm">View</span>
                          </a>
                        ) : null}
                        {c.pdf ? (
                          <a className="btn ghost sm hide-sm" href={c.pdf} target="_blank" rel="noopener noreferrer">
                            <FileText size={15} /> PDF
                          </a>
                        ) : null}
                        {c.verify_url ? (
                          <a className="btn ghost sm hide-sm" href={c.verify_url} target="_blank" rel="noopener noreferrer" title="The public page learners share">
                            <ExternalLink size={15} /> Verify page
                          </a>
                        ) : null}
                        {canWrite && c.status === 'issued' ? (
                          <button className="btn outline sm" style={{ color: 'var(--danger)' }} onClick={() => setRevoke(c)}>
                            Revoke
                          </button>
                        ) : null}
                        {canWrite && c.status === 'revoked' ? (
                          <button className="btn outline sm" onClick={() => restore(c)} disabled={busy === c.id}>
                            <RotateCcw size={15} /> Restore
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {data ? <Pager page={page} count={data.count} size={25} onPage={setPage} /> : null}
      {revoke ? (
        <NoteDialog
          title={`Revoke ${revoke.code}?`}
          hint="Its public page will say it was revoked, and the learner sees your reason."
          action="Revoke"
          danger
          path={`/cms/certificates/${revoke.id}/revoke/`}
          onClose={() => setRevoke(null)}
          onDone={() => (setRevoke(null), toast('Certificate revoked'), reload())}
        />
      ) : null}
    </>
  )
}

function NoteDialog({ title, hint, action, path, danger, onClose, onDone }: { title: string; hint: string; action: string; path: string; danger?: boolean; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  return (
    <>
      <div className="overlay" style={{ zIndex: 42 }} onClick={onClose} />
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title} style={{ zIndex: 43, width: 'min(460px, calc(100vw - 32px))' }}>
        <h2>{title}</h2>
        <Field label="Note to the learner" hint={hint}>
          <textarea className="textarea" rows={4} maxLength={1000} value={note} autoFocus onChange={(e) => setNote(e.target.value)} placeholder="e.g. Add a README with setup steps and a screenshot." />
        </Field>
        {err ? <div className="error-box">{err}</div> : null}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn outline" onClick={onClose}>
            Cancel
          </button>
          <button
            className={`btn ${danger ? 'danger' : ''}`}
            disabled={busy || !note.trim()}
            onClick={async () => {
              setBusy(true)
              try {
                await api(path, { method: 'POST', body: { note } })
                onDone()
              } catch (e) {
                setErr((e as Error).message)
                setBusy(false)
              }
            }}
          >
            {action}
          </button>
        </div>
      </div>
    </>
  )
}

// ---------- course rules ----------

function Courses() {
  const canWrite = useCan('content', true)
  const { data, error, reload } = useData<CertRule[]>('/cms/certificate-rules/')
  const { data: designs } = useData<CertDesign[]>('/cms/certificate-designs/')
  const { data: opts } = useData<Options>('/cms/options/')
  const [editing, setEditing] = useState<Partial<CertRule> | null>(null)
  const free = (opts?.courses ?? []).filter((c) => !data?.some((r) => r.course === c.slug))

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap' }}>
        <span className="muted small">One certificate per course. Courses not listed don't give one.</span>
        {canWrite ? (
          <button className="btn" disabled={!designs?.length || !free.length} title={!designs?.length ? 'Add a design first' : !free.length ? 'Every course has one' : undefined} onClick={() => setEditing({ course: free[0]?.slug, design: designs?.[0]?.id, mode: 'auto', requires_project: false, project_brief: '', is_active: true })}>
            <Plus size={17} /> Add to a course
          </button>
        ) : null}
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty icon={<Award size={30} />} title="No course gives a certificate yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Release</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Issued</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Waiting</th>
                  <th style={{ width: 70 }}>On</th>
                </tr>
              </thead>
              <tbody>
                {data.map((r) => (
                  <tr key={r.id} {...openRow(() => setEditing(r))}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.course_title}</div>
                      <div className="small muted">Design: {r.design_name}</div>
                    </td>
                    <td>
                      <span className={`pill ${r.mode === 'auto' ? 'live' : 'purple'}`}>{r.mode === 'auto' ? 'Auto' : r.requires_project ? 'Manual · project' : 'Manual'}</span>
                    </td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>{r.stats.issued}</td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>{r.stats.pending + r.stats.awaiting_project}</td>
                    <td onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <Switch
                        checked={r.is_active}
                        label={`${r.course_title} certificate on`}
                        onChange={async (v) => {
                          if (!canWrite) return
                          await api(`/cms/certificate-rules/${r.id}/`, { method: 'PATCH', body: { is_active: v } })
                          reload()
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing ? <RuleForm initial={editing} designs={designs ?? []} courses={editing.id ? [] : free} readOnly={!canWrite} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), reload())} /> : null}
    </>
  )
}

function RuleForm({ initial, designs, courses, readOnly, onClose, onSaved }: { initial: Partial<CertRule>; designs: CertDesign[]; courses: { slug: string; title: string }[]; readOnly?: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [r, setR] = useState<Partial<CertRule>>(structuredClone(initial))
  const dirty = useDirty(r)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const set = (p: Partial<CertRule>) => setR((x) => ({ ...x, ...p }))
  const isNew = !r.id
  const design = designs.find((d) => d.id === r.design)

  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      const body = { course: r.course, design: r.design, mode: r.mode, requires_project: r.mode === 'manual' && r.requires_project, project_brief: r.project_brief, is_active: r.is_active }
      await api(isNew ? '/cms/certificate-rules/' : `/cms/certificate-rules/${r.id}/`, { method: isNew ? 'POST' : 'PATCH', body })
      toast('Certificate saved')
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const backfill = async () => {
    setBusy(true)
    try {
      const res = await api<{ made: number }>(`/cms/certificate-rules/${r.id}/backfill/`, { method: 'POST' })
      toast(`${plural(res.made, 'learner')} got a certificate or went to review`)
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const canSave = !busy && !!r.course && !!r.design && !(r.mode === 'manual' && r.requires_project && !r.project_brief?.trim())
  return (
    <Drawer
      page
      readOnly={readOnly}
      dirty={dirty}
      onSave={canSave ? save : undefined}
      title={isNew ? 'Certificate for a course' : `Certificate · ${r.course_title}`}
      onClose={onClose}
      footer={
        <>
          {!isNew ? (
            <button className="btn outline" style={{ marginRight: 'auto', color: 'var(--danger)' }} onClick={() => setConfirm(true)}>
              Remove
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
        <div>
          <div style={{ fontWeight: 600 }}>On</div>
          <div className="small muted">Off = no new certificates for this course. Issued ones stay valid.</div>
        </div>
        <Switch checked={!!r.is_active} onChange={(v) => set({ is_active: v })} label="Certificate on" />
      </div>
      {isNew ? (
        <Field label="Course">
          <select className="select" value={r.course} onChange={(e) => set({ course: e.target.value })}>
            {courses.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.title}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field label="Design">
        <select className="select" value={r.design} onChange={(e) => set({ design: Number(e.target.value) })}>
          {designs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </Field>
      {design ? <img src={design.background} alt="" className="cert-thumb" /> : null}

      <div className="section-title">How it's released</div>
      <div className="choice-row two" role="radiogroup" aria-label="Release">
        <button type="button" role="radio" aria-checked={r.mode === 'auto'} className="choice" onClick={() => set({ mode: 'auto', requires_project: false })}>
          <b>Auto release</b>
          <span>The learner gets it the moment they finish every lesson.</span>
        </button>
        <button type="button" role="radio" aria-checked={r.mode === 'manual'} className="choice" onClick={() => set({ mode: 'manual' })}>
          <b>Manual release</b>
          <span>Finishing sends it to your Review tab. You release it or send it back.</span>
        </button>
      </div>
      {r.mode === 'manual' ? (
        <>
          <label className="row" style={{ gap: 8, fontWeight: 600 }}>
            <input type="checkbox" checked={!!r.requires_project} onChange={(e) => set({ requires_project: e.target.checked })} />
            Ask for a project before review
          </label>
          {r.requires_project ? (
            <Field label="What to build and submit" hint="Shown in the app. Learners send a link (GitHub, live site) and a note.">
              <textarea className="textarea" rows={4} maxLength={1000} value={r.project_brief} placeholder="Build a to-do app with login using MongoDB, Express, React and Node. Put the code on GitHub and send the repo link." onChange={(e) => set({ project_brief: e.target.value })} />
            </Field>
          ) : null}
        </>
      ) : null}

      {!isNew && r.stats ? (
        <>
          <div className="grid grid-3">
            {[
              ['Issued', r.stats.issued],
              ['To review', r.stats.pending],
              ['Waiting for project', r.stats.awaiting_project],
            ].map(([k, v]) => (
              <div key={k} className="box" style={{ gap: 2 }}>
                <div className="stat-label">{k}</div>
                <div className="stat-value num">{v}</div>
              </div>
            ))}
          </div>
          {r.stats.finished_without > 0 && !readOnly ? (
            <div className="box warn" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <div className="grow small">
                <b>{plural(r.stats.finished_without, 'learner')}</b> finished this course before it had a certificate.
              </div>
              <button className="btn sm" onClick={backfill} disabled={busy || dirty || !r.is_active} title={dirty ? 'Save first' : undefined}>
                Give it to them
              </button>
            </div>
          ) : null}
        </>
      ) : null}
      {err ? <div className="error-box">{err}</div> : null}
      {confirm ? (
        <div>
          <div className="overlay" style={{ zIndex: 42 }} onClick={() => setConfirm(false)} />
          <div className="dialog" role="alertdialog" aria-modal="true" style={{ zIndex: 43 }}>
            <h2>Remove the certificate from this course?</h2>
            <div className="muted">New finishers won't get one. Certificates already issued stay valid.</div>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn outline" onClick={() => setConfirm(false)}>
                Cancel
              </button>
              <button
                className="btn danger"
                onClick={async () => {
                  await api(`/cms/certificate-rules/${r.id}/`, { method: 'DELETE' })
                  toast('Removed')
                  onSaved()
                }}
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </Drawer>
  )
}

// ---------- designs ----------

function Designs() {
  const canWrite = useCan('content', true)
  const { data, error, reload } = useData<CertDesign[]>('/cms/certificate-designs/')
  const [editing, setEditing] = useState<Partial<CertDesign> | null>(null)
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap' }}>
        <span className="muted small">The background image of a certificate, plus where the name, course, date and ID go.</span>
        {canWrite ? (
          <button className="btn" onClick={() => setEditing({ name: '', layout: [{ key: 'name', x: 50, y: 46, size: 4.5, color: '#101828', align: 'center', font: 'serif', bold: true }, { key: 'course', x: 50, y: 62, size: 2.4, color: '#2F5BEA', align: 'center', font: 'sans', bold: true }, { key: 'date', x: 22, y: 84, size: 1.6, color: '#344054', align: 'center', font: 'sans', bold: true }, { key: 'code', x: 78, y: 84, size: 1.6, color: '#344054', align: 'center', font: 'sans', bold: true }] })}>
            <Plus size={17} /> New design
          </button>
        ) : null}
      </div>
      {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
        <div className="card">
          <Empty icon={<Award size={30} />} title="No designs yet" />
        </div>
      ) : (
        <div className="grid grid-3">
          {data.map((d) => (
            <button key={d.id} className="card design-card" onClick={() => setEditing(d)}>
              <img src={d.background} alt="" />
              <div style={{ padding: '10px 14px' }}>
                <div style={{ fontWeight: 700 }}>{d.name}</div>
                <div className="small muted">{d.courses.length ? d.courses.join(', ') : 'Not used by a course yet'}</div>
              </div>
            </button>
          ))}
        </div>
      )}
      {editing ? <CertDesigner initial={editing} readOnly={!canWrite} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), reload())} /> : null}
    </>
  )
}
