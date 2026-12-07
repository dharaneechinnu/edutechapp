import { KeyRound, Plus, UserCog } from 'lucide-react'
import { useState } from 'react'
import { api, ROLE_LABEL, type AccessLevel, type AccessOptions, type Role, type StaffMember } from '../api/client'
import { Drawer, DrawerCancel, Empty, Field, Seg, Spinner, Switch } from '../components/ui'
import { useDirty } from '../hooks/useDirty'
import { fmtDate, openRow } from '../lib/utils'
import { useSession } from '../session/useSession'
import { useToast } from '../lib/toast'
import { useData } from '../hooks/useData'
import { PageTitle } from '../components/Layout'

const ROLE_INFO: { role: Role; c: string; can: string; who: string }[] = [
  // Brand colours, strongest role first. Red stays reserved for errors and destructive actions.
  { role: 'super_admin', c: 'var(--primary-text)', can: 'Everything, plus Django admin', who: 'Made in Django admin only' },
  { role: 'admin', c: 'var(--blue-text)', can: 'Whole CMS: content, learners, settings, team', who: 'Made by a Super admin or Admin' },
  { role: 'content_admin', c: 'var(--purple-text)', can: 'Create, edit, delete content; moderate comments', who: 'Made by a Super admin or Admin' },
  { role: 'content_viewer', c: 'var(--muted)', can: 'View dashboard and content only', who: 'Made by a Super admin or Admin' },
]
const LEVEL_LABEL: Record<AccessLevel, string> = { none: 'No access', view: 'View', admin: 'Admin' }
type Access = Record<string, AccessLevel>

/** Area by area: No access, View (see only) or Admin (see and change). The role fills in the starting values. */
function AccessEditor({ opts, role, value, onChange }: { opts: AccessOptions | null; role: Role; value: Access; onChange: (a: Access) => void }) {
  if (!opts) return <Spinner />
  const fixed = opts.fixed_roles.includes(role)
  const defaults = opts.defaults[role]
  const changed = opts.areas.some((a) => value[a.key] !== defaults[a.key])
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ alignItems: 'baseline' }}>
        <span className="grow small muted">
          {fixed ? `${ROLE_LABEL[role]}s always have full access.` : 'View can see an area. Admin can also add, change and delete in it.'}
        </span>
        {changed && !fixed ? (
          <button type="button" className="btn ghost sm" onClick={() => onChange({ ...defaults })}>
            Reset to {ROLE_LABEL[role]}
          </button>
        ) : null}
      </div>
      <div className="access-list">
        {opts.areas.map((a) => {
          const lvl = fixed ? defaults[a.key] : (value[a.key] ?? defaults[a.key])
          const top = opts.levels.indexOf(a.max)
          return (
            <div key={a.key} className="access-row">
              <span className="grow">
                <b>
                  {a.label}
                  {!fixed && lvl !== defaults[a.key] ? <span className="pill orange" style={{ marginLeft: 8 }}>Changed</span> : null}
                </b>
                <span className="small muted" style={{ display: 'block' }}>{a.desc}</span>
              </span>
              <Seg<AccessLevel>
                label={`${a.label} access`}
                value={lvl}
                onChange={(v) => onChange({ ...value, [a.key]: v })}
                options={opts.levels.map((l, i) => ({
                  value: l,
                  label: LEVEL_LABEL[l],
                  disabled: fixed || i > top,
                  title: !fixed && i > top ? (a.key === 'team' ? 'Only Admins can add or change people' : 'This area is view-only') : undefined,
                }))}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** "Learners: View, Settings: No access": what differs from the role, for the list. */
function accessSummary(m: StaffMember, opts: AccessOptions | null) {
  if (!opts || !m.custom_access) return null
  const d = opts.defaults[m.role]
  return opts.areas
    .filter((a) => m.access[a.key] !== d[a.key])
    .map((a) => `${a.label}: ${LEVEL_LABEL[m.access[a.key]]}`)
    .join(' · ')
}

const COLOR: Record<Role, string> = Object.fromEntries(ROLE_INFO.map((r) => [r.role, r.c])) as Record<Role, string>

/** A readable temporary password the new member must change at first sign-in. */
function tempPassword() {
  const words = ['River', 'Mango', 'Pixel', 'Comet', 'Lotus', 'Tiger', 'Maple', 'Orbit']
  const pick = () => words[Math.floor(Math.random() * words.length)]
  return `${pick()}-${pick()}-${Math.floor(1000 + Math.random() * 9000)}`
}

export default function Team() {
  const { me } = useSession()
  const { data, error, reload } = useData<StaffMember[]>('/cms/staff/')
  const [editing, setEditing] = useState<StaffMember | 'new' | null>(null)
  const { data: opts } = useData<AccessOptions>('/cms/staff/access-options/')

  return (
    <>
      <div className="page-head">
        <PageTitle>Team</PageTitle>
        {me.can_create.length ? (
          <button className="btn" onClick={() => setEditing('new')}>
            <Plus size={17} /> Add team member
          </button>
        ) : null}
      </div>
      <div className="split" style={{ alignItems: 'start' }}>
        <div className="card">
          {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
            <Empty icon={<UserCog size={30} />} title="No team yet" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Person</th>
                    <th>Role</th>
                    <th className="hide-sm">Added by</th>
                    <th className="hide-sm">Last sign-in</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((m) => (
                    <tr key={m.id} {...(m.can_manage ? openRow(() => setEditing(m)) : {})} style={{ opacity: m.is_active ? 1 : 0.5 }}>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {m.name || m.email} {m.id === me.id ? <span className="pill draft">You</span> : null}
                        </div>
                        <div className="small muted">{m.email}</div>
                      </td>
                      <td>
                        <span className="pill" style={{ background: `color-mix(in srgb, ${COLOR[m.role]} 15%, transparent)`, color: COLOR[m.role] }}>
                          {m.role_label}
                        </span>
                        {accessSummary(m, opts) ? <div className="small" style={{ color: 'var(--orange-text)', marginTop: 4 }}>Custom: {accessSummary(m, opts)}</div> : null}
                        {!m.is_active ? <div className="small muted">Turned off</div> : m.must_change_password ? <div className="small muted">Password not set yet</div> : null}
                      </td>
                      <td className="hide-sm muted">{m.created_by_name ?? '—'}</td>
                      <td className="hide-sm muted">{m.last_login ? fmtDate(m.last_login) : 'Never'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="card card-pad stack" style={{ gap: 10 }}>
          <h2>Who can do what</h2>
          <div className="tree">
            {ROLE_INFO.map((r, i) => (
              <div key={r.role} style={{ '--c': r.c, marginLeft: Math.min(i, 2) * 16 } as React.CSSProperties}>
                <b>
                  {ROLE_LABEL[r.role]} {r.role === me.role ? <span className="role">You</span> : null}
                </b>
                <span>{r.can}</span>
                <span style={{ display: 'block', fontSize: 12 }}>{r.who}</span>
              </div>
            ))}
          </div>
          <div className="small muted">Nobody can change someone above them, or their own role. Admins can also give a Content admin or Content viewer more or less access, area by area.</div>
        </div>
      </div>
      {editing === 'new' ? <AddMember opts={opts} roles={me.can_create} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), reload())} /> : null}
      {editing && editing !== 'new' ? <EditMember opts={opts} m={editing} roles={me.can_create} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), reload())} /> : null}
    </>
  )
}

function RolePicker({ roles, value, onChange }: { roles: Role[]; value: Role; onChange: (r: Role) => void }) {
  return (
    <div className="stack" style={{ gap: 8 }} role="radiogroup" aria-label="Role">
      {roles.map((r) => {
        const info = ROLE_INFO.find((x) => x.role === r)!
        const on = value === r
        return (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(r)}
            className="box"
            style={{ flexDirection: 'row', alignItems: 'center', cursor: 'pointer', textAlign: 'left', background: on ? 'var(--sel)' : 'transparent', borderColor: on ? 'var(--primary)' : undefined }}
          >
            <span style={{ width: 18, height: 18, borderRadius: 9, border: `5px solid ${on ? 'var(--primary)' : 'var(--line)'}`, flex: 'none' }} />
            <span className="grow">
              <b>{ROLE_LABEL[r]}</b>
              <span className="small muted" style={{ display: 'block' }}>{info.can}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

function AddMember({ opts, roles, onClose, onSaved }: { opts: AccessOptions | null; roles: Role[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [f, setF] = useState({ name: '', email: '', role: roles[roles.length - 1], password: tempPassword() })
  const [access, setAccess] = useState<Access>({})
  const shown = { ...(opts?.defaults[f.role] ?? {}), ...access }
  const dirty = useDirty({ name: f.name, email: f.email, role: f.role, access })
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      await api('/cms/staff/', { method: 'POST', body: { ...f, access: shown } })
      toast(`${f.name} added as ${ROLE_LABEL[f.role]}`)
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const canSave = !(busy || !f.name.trim() || !f.email.trim())
  return (
    <Drawer
      dirty={dirty}
      onSave={canSave ? save : undefined}
      title="Add team member"
      onClose={onClose}
      footer={
        <>
          <DrawerCancel />
          <button className="btn" onClick={save} disabled={!canSave}>
            {busy ? 'Adding…' : 'Add'}
          </button>
        </>
      }
    >
      <Field label="Name">
        <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </Field>
      <Field label="Work email" hint="They sign in to the CMS with this">
        <input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      </Field>
      <div className="field">
        <span>Role</span>
        <RolePicker
          roles={roles}
          value={f.role}
          onChange={(role) => {
            setF({ ...f, role })
            setAccess({}) // a new role starts from its own defaults
          }}
        />
      </div>
      <div className="field">
        <span>Access</span>
        <AccessEditor opts={opts} role={f.role} value={shown} onChange={setAccess} />
      </div>
      <Field label="Temporary password" hint="Share it with them privately. They must change it at first sign-in.">
        <div className="row">
          <input className="input mono" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          <button type="button" className="btn outline sm" onClick={() => setF({ ...f, password: tempPassword() })}>
            New
          </button>
        </div>
      </Field>
      {err ? <div className="error-box">{err}</div> : null}
    </Drawer>
  )
}

function EditMember({ opts, m, roles, onClose, onSaved }: { opts: AccessOptions | null; m: StaffMember; roles: Role[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [role, setRole] = useState<Role>(m.role)
  const [active, setActive] = useState(m.is_active)
  const [access, setAccess] = useState<Access>(m.access)
  const dirty = useDirty([role, active, access])
  const [reset, setReset] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      await api(`/cms/staff/${m.id}/`, { method: 'PATCH', body: { role, is_active: active, access } })
      if (reset) await api(`/cms/staff/${m.id}/reset-password/`, { method: 'POST', body: { password: reset } })
      toast('Saved. They’ll be signed out to apply it.')
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const canSave = !(busy)
  return (
    <Drawer
      dirty={dirty}
      onSave={canSave ? save : undefined}
      title={m.name || m.email}
      onClose={onClose}
      footer={
        <>
          <DrawerCancel />
          <button className="btn" onClick={save} disabled={!canSave}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <div className="small muted">{m.email} · added {fmtDate(m.date_joined)}{m.created_by_name ? ` by ${m.created_by_name}` : ''}</div>
      <div className="field">
        <span>Role</span>
        <RolePicker
          roles={roles}
          value={role}
          onChange={(r) => {
            setRole(r)
            if (opts) setAccess({ ...opts.defaults[r] }) // a new role starts from its own defaults
          }}
        />
      </div>
      <div className="field">
        <span>Access</span>
        <AccessEditor opts={opts} role={role} value={access} onChange={setAccess} />
      </div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span>
          <b>Account on</b>
          <span className="small muted" style={{ display: 'block' }}>Turning off signs them out everywhere</span>
        </span>
        <Switch checked={active} onChange={setActive} label="Account on" />
      </div>
      <div className="box">
        <div className="row">
          <KeyRound size={18} />
          <b className="grow">Reset password</b>
          {reset === null ? (
            <button type="button" className="btn outline sm" onClick={() => setReset(tempPassword())}>
              Make temporary password
            </button>
          ) : null}
        </div>
        {reset !== null ? (
          <>
            <input className="input mono" value={reset} onChange={(e) => setReset(e.target.value)} aria-label="Temporary password" />
            <div className="small muted">They must change it at next sign-in. Saved when you press Save.</div>
          </>
        ) : null}
      </div>
      {err ? <div className="error-box">{err}</div> : null}
    </Drawer>
  )
}
