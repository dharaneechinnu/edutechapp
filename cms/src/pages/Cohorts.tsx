import { CalendarPlus, Copy, ExternalLink, Eye, EyeOff, Link2, Pencil, Pin, Plus, RefreshCw, Trash2, UserPlus, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { api, type Cohort, type CohortMemberRow, type CohortPost, type CohortSession, type Options } from '../api/client'
import { Confirm, Drawer, DrawerCancel, Empty, Field, SaveButtons, Seg, Spinner } from '../components/ui'
import { BulkBar, DeleteDialog, RowMenu, SelectAllCell, SelectCell } from '../components/list'
import { useEditorUrl, usePublishRows, useSelection } from '../hooks/useListActions'
import { copyLink, fmtDate, openRow, plural } from '../lib/utils'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'
import { useData } from '../hooks/useData'
import { usePublish } from '../hooks/usePublish'
import { useDirtyState } from '../hooks/useDirty'
import { PageTitle } from '../components/Layout'

const PHASE: Record<Cohort['phase'], [string, string]> = { upcoming: ['Upcoming', 'blue'], running: ['Running', 'live'], finished: ['Finished', 'draft'] }
const today = () => new Date().toISOString().slice(0, 10)
const plusDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const toLocal = (iso: string | undefined) => {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export default function Cohorts() {
  const canWrite = useCan('content', true)
  const { data, error, reload } = useData<Cohort[]>('/cms/cohorts/')
  const { data: opts } = useData<Options>('/cms/options/')
  const [editing, setEditing] = useState<Partial<Cohort> | null>(null)
  const open = editing?.id ? data?.find((c) => c.id === editing.id) ?? editing : editing
  const toast = useToast()
  const [deleting, setDeleting] = useState<number[] | null>(null)
  const sel = useSelection((data ?? []).map((c) => c.id))
  const { publish: show, busy: showing } = usePublishRows<number>((id) => `/cms/cohorts/${id}/`, reload, 'is_active')
  const visOf = (ids: number[]) => ids.map((id) => ({ id, live: !!data?.find((x) => x.id === id)?.is_active }))
  const WORDS: [string, string] = ['Shown to learners', 'Hidden from learners']
  useEditorUrl({ base: '/cohorts', rows: data, current: editing ? editing.id ?? 'new' : null, open: setEditing, openNew: canWrite ? () => setEditing({ name: '', course: opts?.courses[0]?.slug, starts_on: plusDays(7), ends_on: plusDays(63), capacity: 0, join_mode: 'code', is_active: true, description: '', mentor_name: '', community_url: '' }) : undefined })

  return (
    <>
      <div className="page-head">
        <PageTitle desc={<>A cohort is a batch of learners who take one course together on set dates, with live sessions, updates from your team and a progress leaderboard. Learners join with a code, or you add them.</>}>Cohorts</PageTitle>
        {canWrite ? (
          <button className="btn" onClick={() => setEditing({ name: '', course: opts?.courses[0]?.slug, starts_on: plusDays(7), ends_on: plusDays(63), capacity: 0, join_mode: 'code', is_active: true, description: '', mentor_name: '', community_url: '' })}>
            <Plus size={17} /> New cohort
          </button>
        ) : null}
      </div>
      {canWrite ? (
        <BulkBar count={sel.count} noun={['cohort', 'cohorts']} busy={showing} onClear={sel.clear} onDelete={() => setDeleting(sel.ids)}>
          <button type="button" className="btn outline sm" disabled={showing} onClick={() => show(visOf(sel.ids), true, WORDS).then(sel.clear)}>
            <Eye size={14} /> Show
          </button>
          <button type="button" className="btn outline sm" disabled={showing} onClick={() => show(visOf(sel.ids), false, WORDS).then(sel.clear)}>
            <EyeOff size={14} /> Hide
          </button>
        </BulkBar>
      ) : null}
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty icon={<UsersRound size={30} />} title="No cohorts yet" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {canWrite ? <SelectAllCell sel={sel} /> : null}
                  <th>Cohort</th>
                  <th className="hide-sm">Dates</th>
                  <th style={{ textAlign: 'right' }}>Learners</th>
                  <th className="hide-sm">Join code</th>
                  <th>Status</th>
                  <th className="menu-cell"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id} {...openRow(() => setEditing(c))} aria-selected={sel.has(c.id) || undefined}>
                    {canWrite ? <SelectCell sel={sel} id={c.id} label={c.name} /> : null}
                    <td>
                      <div style={{ fontWeight: 600 }}>{c.name}</div>
                      <div className="small muted">
                        {c.course_title}
                        {c.week ? ` · week ${c.week}` : ''}
                        <span className="show-sm"> · {fmtDate(c.starts_on)} – {fmtDate(c.ends_on)}</span>
                      </div>
                    </td>
                    <td className="hide-sm small">
                      {fmtDate(c.starts_on)} – {fmtDate(c.ends_on)}
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>
                      {c.member_count}
                      {c.capacity ? <span className="muted">/{c.capacity}</span> : null}
                    </td>
                    <td className="hide-sm mono">{c.join_mode === 'code' ? c.join_code : <span className="muted small">Team adds</span>}</td>
                    <td>
                      <span className={`pill ${c.is_active ? PHASE[c.phase][1] : 'draft'}`}>{c.is_active ? PHASE[c.phase][0] : 'Hidden'}</span>
                    </td>
                    <RowMenu
                      label={c.name}
                      items={[
                        { label: canWrite ? 'Edit' : 'View', icon: Pencil, onClick: () => setEditing(c) },
                        ...(canWrite ? [{ label: c.is_active ? 'Hide from learners' : 'Show to learners', icon: c.is_active ? EyeOff : Eye, onClick: () => show([{ id: c.id, live: c.is_active }], !c.is_active, WORDS) }] : []),
                        ...(c.join_mode === 'code' && c.join_code ? [{ label: 'Copy join code', icon: Copy, onClick: () => navigator.clipboard?.writeText(c.join_code).then(() => toast('Join code copied')) }] : []),
                        { label: 'Copy link', icon: Link2, onClick: () => copyLink(`/cohorts/${c.uid}/edit`, toast) },
                        ...(canWrite ? ['sep' as const, { label: 'Delete', icon: Trash2, danger: true, onClick: () => setDeleting([c.id]) }] : []),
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
          kind="cohort"
          ids={deleting}
          noun={['cohort', 'cohorts']}
          path={(id) => `/cms/cohorts/${id}/`}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            sel.clear()
            reload()
          }}
        />
      ) : null}
      {open ? <CohortEditor key={open.id ?? 'new'} initial={open} courses={opts?.courses ?? []} readOnly={!canWrite} onClose={() => setEditing(null)} onSaved={(c) => (reload(), c ? setEditing(c) : setEditing(null))} reload={reload} /> : null}
    </>
  )
}

type Tab = 'details' | 'members' | 'schedule' | 'updates'

function CohortEditor({ initial, courses, readOnly, onClose, onSaved, reload }: { initial: Partial<Cohort>; courses: Options['courses']; readOnly?: boolean; onClose: () => void; onSaved: (c?: Cohort) => void; reload: () => void }) {
  const toast = useToast()
  const [c, setC] = useState<Partial<Cohort>>(structuredClone(initial))
  const [tab, setTab] = useState<Tab>('details')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const details = { name: c.name, course: c.course, description: c.description, starts_on: c.starts_on, ends_on: c.ends_on, capacity: c.capacity, join_mode: c.join_mode, mentor_name: c.mentor_name, community_url: c.community_url, is_active: c.is_active }
  const { dirty, markClean } = useDirtyState(details)
  const [saved, setSaved] = useState<Partial<Cohort>>(() => structuredClone(initial))
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const set = (p: Partial<Cohort>) => setC((x) => ({ ...x, ...p }))
  const isNew = !c.id

  const save = async (close = false) => {
    setBusy(true)
    setErr(null)
    try {
      const out = await api<Cohort>(isNew ? '/cms/cohorts/' : `/cms/cohorts/${c.id}/`, { method: isNew ? 'POST' : 'PATCH', body: details })
      toast(isNew ? 'Cohort created. Share the join code with learners.' : c.is_active !== saved.is_active ? (c.is_active ? 'Shown to learners' : 'Hidden from learners. Members stay in it.') : 'Cohort saved')
      markClean(details)
      setSaved(structuredClone(c))
      setSavedAt(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))
      onSaved(close ? undefined : out)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const canSave = !busy && !!c.name?.trim() && !!c.course && !!c.starts_on && !!c.ends_on
  const showIt = usePublish(!!c.is_active, (x) => set({ is_active: x }), save)
  const discard = () => {
    setC((x) => ({ ...x, ...Object.fromEntries(Object.keys(details).map((k) => [k, saved[k as keyof Cohort]])) }))
    setErr(null)
  }
  return (
    <Drawer
      readOnly={readOnly}
      dirty={tab === 'details' && dirty}
      onSave={tab === 'details' && canSave ? () => save(false) : undefined}
      title={isNew ? 'New cohort' : c.name}
      live={isNew ? undefined : !!saved.is_active}
      status={savedAt ? `Saved at ${savedAt}` : null}
      onClose={onClose}
      footer={
        tab === 'details' ? (
          <SaveButtons isNew={isNew} busy={busy} canSave={canSave} onSave={save} onDiscard={discard} publish={{ live: !!saved.is_active, onChange: showIt, labels: ['Show to learners', 'Hide'] }} noun="cohort" />
        ) : (
          <DrawerCancel label="Close" />
        )
      }
    >
      {!isNew ? (
        <Seg
          value={tab}
          onChange={setTab}
          options={[
            { value: 'details', label: 'Details' },
            { value: 'members', label: `Learners · ${c.member_count ?? 0}` },
            { value: 'schedule', label: `Schedule · ${c.sessions?.length ?? 0}` },
            { value: 'updates', label: `Updates · ${c.posts?.length ?? 0}` },
          ]}
        />
      ) : null}

      {tab === 'details' ? (
        <>
          {!isNew ? <JoinCode cohort={c as Cohort} readOnly={readOnly} onChange={(code) => (set({ join_code: code }), reload())} /> : null}
          {!isNew ? (
            <div className={`state-note ${saved.is_active ? 'on' : ''}`}>
              {saved.is_active ? 'Learners can see this cohort in the app.' : 'Hidden in the app. Members stay in it. Use Show to learners in the bar below.'}
            </div>
          ) : null}
          <div className="grid grid-2">
            <Field label="Name">
              <input className="input" maxLength={80} value={c.name ?? ''} placeholder="C++ & DSA · January batch" onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field label="Course">
              <select className="select" value={c.course} onChange={(e) => set({ course: e.target.value })}>
                {courses.map((x) => (
                  <option key={x.slug} value={x.slug}>
                    {x.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Starts">
              <input className="input" type="date" value={c.starts_on ?? today()} onChange={(e) => set({ starts_on: e.target.value })} />
            </Field>
            <Field label="Ends">
              <input className="input" type="date" value={c.ends_on ?? ''} onChange={(e) => set({ ends_on: e.target.value })} />
            </Field>
            <Field label="How learners join">
              <select className="select" value={c.join_mode} onChange={(e) => set({ join_mode: e.target.value as Cohort['join_mode'] })}>
                <option value="code">With the join code</option>
                <option value="closed">Only people you add</option>
              </select>
            </Field>
            <Field label="Seats" hint="0 = no limit">
              <input className="input" type="number" min={0} value={c.capacity ?? 0} onChange={(e) => set({ capacity: Math.max(0, Number(e.target.value) || 0) })} />
            </Field>
            <Field label="Mentor" hint="Optional: who runs it">
              <input className="input" maxLength={80} value={c.mentor_name ?? ''} placeholder="Kavin (Senior engineer)" onChange={(e) => set({ mentor_name: e.target.value })} />
            </Field>
            <Field label="Community group" hint="Optional WhatsApp, Discord or Telegram link">
              <input className="input" value={c.community_url ?? ''} placeholder="https://chat.whatsapp.com/…" onChange={(e) => set({ community_url: e.target.value.trim() })} />
            </Field>
          </div>
          <Field label="About this cohort" hint="Shown to members: the plan, the pace, what to expect">
            <textarea className="textarea" rows={4} maxLength={1000} value={c.description ?? ''} onChange={(e) => set({ description: e.target.value })} />
          </Field>
          {err ? <div className="error-box">{err}</div> : null}
        </>
      ) : tab === 'members' ? (
        <Members cohort={c as Cohort} readOnly={readOnly} onChange={reload} />
      ) : tab === 'schedule' ? (
        <Schedule cohort={c as Cohort} readOnly={readOnly} onChange={(sessions) => (set({ sessions }), reload())} />
      ) : (
        <Updates cohort={c as Cohort} readOnly={readOnly} onChange={(posts) => (set({ posts }), reload())} />
      )}
    </Drawer>
  )
}

function JoinCode({ cohort, readOnly, onChange }: { cohort: Cohort; readOnly?: boolean; onChange: (code: string) => void }) {
  const toast = useToast()
  const [ask, setAsk] = useState(false)
  if (cohort.join_mode !== 'code') return <div className="box small">Learners can't join by themselves. Add them in the Learners tab.</div>
  return (
    <div className="join-code">
      <div>
        <div className="small muted">Join code</div>
        <div className="code-big mono">{cohort.join_code}</div>
        <div className="small muted">Learners enter it in the app: Settings › Cohorts › Join.</div>
      </div>
      <div className="row" style={{ gap: 6 }}>
        <button
          type="button"
          className="btn outline sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(cohort.join_code)
              toast('Code copied')
            } catch {
              toast('Copy it from the screen', 'err')
            }
          }}
        >
          <Copy size={15} /> Copy
        </button>
        {!readOnly ? (
          <button type="button" className="btn ghost sm" onClick={() => setAsk(true)} title="The old code stops working">
            <RefreshCw size={15} /> New code
          </button>
        ) : null}
      </div>
      {ask ? (
        <Confirm
          title="Make a new join code?"
          text="The old code stops working. People already in the cohort stay."
          action="New code"
          onNo={() => setAsk(false)}
          onYes={async () => {
            const r = await api<{ join_code: string }>(`/cms/cohorts/${cohort.id}/new_code/`, { method: 'POST' })
            setAsk(false)
            onChange(r.join_code)
            toast(`New code: ${r.join_code}`)
          }}
        />
      ) : null}
    </div>
  )
}

function Members({ cohort, readOnly, onChange }: { cohort: Cohort; readOnly?: boolean; onChange: () => void }) {
  const toast = useToast()
  const { data, error, reload } = useData<CohortMemberRow[]>(`/cms/cohorts/${cohort.id}/members/`)
  const [phones, setPhones] = useState('')
  const [busy, setBusy] = useState(false)

  const add = async () => {
    setBusy(true)
    try {
      const r = await api<{ added: number; not_found: string[] }>(`/cms/cohorts/${cohort.id}/members/`, { method: 'POST', body: { phones: phones.split(/[\s,;]+/).filter(Boolean) } })
      toast(r.not_found.length ? `Added ${r.added}. Not signed up yet: ${r.not_found.join(', ')}` : `Added ${plural(r.added, 'learner')}`, r.not_found.length ? 'err' : 'ok')
      setPhones('')
      reload()
      onChange()
    } catch (e) {
      toast((e as Error).message, 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {!readOnly ? (
        <div className="box" style={{ gap: 8 }}>
          <b className="row" style={{ gap: 6 }}>
            <UserPlus size={16} /> Add learners
          </b>
          <div className="row">
            <input className="input grow" value={phones} placeholder="Mobile numbers, separated by commas" onChange={(e) => setPhones(e.target.value)} />
            <button className="btn" disabled={busy || !phones.trim()} onClick={add}>
              Add
            </button>
          </div>
          <div className="small muted">They must have signed in to the app once.</div>
        </div>
      ) : null}
      {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
        <Empty icon={<UsersRound size={28} />} title="No learners yet" />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>#</th>
                <th>Learner</th>
                <th>Progress</th>
                <th className="hide-sm" style={{ textAlign: 'right' }}>Streak</th>
                <th aria-label="Remove" />
              </tr>
            </thead>
            <tbody>
              {data.map((m) => (
                <tr key={m.user_id}>
                  <td className="num muted">{m.rank}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{m.full_name || m.name}</div>
                    <div className="small muted">{m.phone}</div>
                  </td>
                  <td style={{ minWidth: 140 }}>
                    <div className="bar">
                      <span style={{ width: `${m.percent}%` }} />
                    </div>
                    <div className="small muted">
                      {m.done}/{m.total} lessons · {m.percent}%
                    </div>
                  </td>
                  <td className="hide-sm num" style={{ textAlign: 'right' }}>
                    {m.streak}d
                  </td>
                  <td>
                    {!readOnly ? (
                      <button
                        className="icon-btn danger"
                        aria-label={`Remove ${m.full_name || m.name}`}
                        onClick={async () => {
                          await api(`/cms/cohorts/${cohort.id}/members/${m.user_id}/`, { method: 'DELETE' })
                          reload()
                          onChange()
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function Schedule({ cohort, readOnly, onChange }: { cohort: Cohort; readOnly?: boolean; onChange: (s: CohortSession[]) => void }) {
  const toast = useToast()
  const [list, setList] = useState(cohort.sessions)
  const [form, setForm] = useState<Partial<CohortSession> | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const update = (next: CohortSession[]) => {
    const sorted = [...next].sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    setList(sorted)
    onChange(sorted)
  }
  const save = async () => {
    setErr(null)
    try {
      const body = { ...form, starts_at: form?.starts_at ? new Date(form.starts_at).toISOString() : null }
      const s = await api<CohortSession>(form?.id ? `/cms/cohorts/${cohort.id}/sessions/${form.id}/` : `/cms/cohorts/${cohort.id}/sessions/`, { method: form?.id ? 'PATCH' : 'POST', body })
      update(form?.id ? list.map((x) => (x.id === s.id ? s : x)) : [...list, s])
      setForm(null)
      toast('Session saved')
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <>
      {!readOnly && !form ? (
        <button className="btn outline" style={{ alignSelf: 'flex-start' }} onClick={() => setForm({ title: '', starts_at: toLocal(new Date(Date.now() + 864e5).toISOString()), duration_minutes: 60, meeting_url: '', recording_url: '', description: '' })}>
          <CalendarPlus size={16} /> Add session
        </button>
      ) : null}
      {form ? (
        <div className="box" style={{ gap: 10 }}>
          <div className="grid grid-2">
            <Field label="Title">
              <input className="input" maxLength={100} value={form.title ?? ''} placeholder="Live class: pointers and references" onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            <Field label="Starts">
              <input className="input" type="datetime-local" value={form.starts_at?.length === 16 ? form.starts_at : toLocal(form.starts_at)} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
            </Field>
            <Field label="Meeting link" hint="Google Meet, Zoom… Learners see it from 15 minutes before">
              <input className="input" value={form.meeting_url ?? ''} placeholder="https://meet.google.com/…" onChange={(e) => setForm({ ...form, meeting_url: e.target.value.trim() })} />
            </Field>
            <Field label="Minutes">
              <input className="input" type="number" min={5} max={480} value={form.duration_minutes ?? 60} onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })} />
            </Field>
            <Field label="Recording" hint="Add after the session">
              <input className="input" value={form.recording_url ?? ''} placeholder="https://youtu.be/…" onChange={(e) => setForm({ ...form, recording_url: e.target.value.trim() })} />
            </Field>
            <Field label="Note" hint="Optional">
              <input className="input" maxLength={300} value={form.description ?? ''} placeholder="Bring a question from this week's practice" onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
          </div>
          {err ? <div className="error-box">{err}</div> : null}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn outline" onClick={() => (setForm(null), setErr(null))}>
              Cancel
            </button>
            <button className="btn" disabled={!form.title?.trim() || !form.starts_at} onClick={save}>
              Save session
            </button>
          </div>
        </div>
      ) : null}
      {list.length === 0 && !form ? <Empty icon={<CalendarPlus size={28} />} title="No sessions yet" /> : null}
      <div className="stack" style={{ gap: 8 }}>
        {list.map((s) => (
          <div key={s.id} className="box" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <div className="grow">
              <b>{s.title}</b>
              <div className="small muted">
                {when(s.starts_at)} · {s.duration_minutes} min
                {s.recording_url ? ' · recording added' : ''}
              </div>
            </div>
            {s.meeting_url ? (
              <a className="btn ghost sm" href={s.meeting_url} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={14} /> Link
              </a>
            ) : null}
            {!readOnly ? (
              <>
                <button className="btn outline sm" onClick={() => setForm(s)}>
                  Edit
                </button>
                <button
                  className="icon-btn danger"
                  aria-label={`Delete ${s.title}`}
                  onClick={async () => {
                    await api(`/cms/cohorts/${cohort.id}/sessions/${s.id}/`, { method: 'DELETE' })
                    update(list.filter((x) => x.id !== s.id))
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </>
            ) : null}
          </div>
        ))}
      </div>
    </>
  )
}

function Updates({ cohort, readOnly, onChange }: { cohort: Cohort; readOnly?: boolean; onChange: (p: CohortPost[]) => void }) {
  const [list, setList] = useState(cohort.posts)
  const [text, setText] = useState('')
  const [pin, setPin] = useState(false)
  const update = (next: CohortPost[]) => {
    const sorted = [...next].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.created.localeCompare(a.created))
    setList(sorted)
    onChange(sorted)
  }
  return (
    <>
      {!readOnly ? (
        <div className="box" style={{ gap: 8 }}>
          <textarea className="textarea" rows={3} maxLength={2000} value={text} placeholder="Week 3 starts today: recursion. Live class Thursday 7 pm." onChange={(e) => setText(e.target.value)} />
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <label className="row" style={{ gap: 6, fontWeight: 600 }}>
              <input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} /> Pin to the top
            </label>
            <button
              className="btn"
              disabled={!text.trim()}
              onClick={async () => {
                const p = await api<CohortPost>(`/cms/cohorts/${cohort.id}/posts/`, { method: 'POST', body: { text, pinned: pin } })
                update([p, ...list])
                setText('')
                setPin(false)
              }}
            >
              Post update
            </button>
          </div>
        </div>
      ) : null}
      {list.length === 0 ? <Empty icon={<Pin size={28} />} title="No updates yet" /> : null}
      <div className="stack" style={{ gap: 8 }}>
        {list.map((p) => (
          <div key={p.id} className="box" style={{ gap: 6 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="small muted">
                {p.pinned ? 'Pinned · ' : ''}
                {fmtDate(p.created)}
              </span>
              {!readOnly ? (
                <div className="row" style={{ gap: 2 }}>
                  <button
                    className="btn ghost sm"
                    onClick={async () => {
                      const r = await api<CohortPost>(`/cms/cohorts/${cohort.id}/posts/${p.id}/`, { method: 'PATCH', body: { pinned: !p.pinned } })
                      update(list.map((x) => (x.id === p.id ? r : x)))
                    }}
                  >
                    {p.pinned ? 'Unpin' : 'Pin'}
                  </button>
                  <button
                    className="icon-btn danger"
                    aria-label="Delete update"
                    onClick={async () => {
                      await api(`/cms/cohorts/${cohort.id}/posts/${p.id}/`, { method: 'DELETE' })
                      update(list.filter((x) => x.id !== p.id))
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ) : null}
            </div>
            <div style={{ whiteSpace: 'pre-wrap' }}>{p.text}</div>
          </div>
        ))}
      </div>
    </>
  )
}
