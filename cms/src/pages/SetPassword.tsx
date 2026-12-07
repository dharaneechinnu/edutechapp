import { KeyRound } from 'lucide-react'
import { useState } from 'react'
import { api, auth } from '../api/client'
import { Field } from '../components/ui'
import { useSession } from '../session/useSession'

/** First sign-in with a password someone else set: choose your own before using the CMS. */
export default function SetPassword() {
  const { me, reload } = useSession()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (next !== again) return setErr('The two new passwords are different.')
    setBusy(true)
    setErr(null)
    try {
      const r = await api<{ access: string; refresh: string }>('/cms/me/password/', { method: 'POST', body: { current, new: next } })
      const t = auth.get()
      if (t) auth.set({ ...t, access: r.access, refresh: r.refresh })
      reload()
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <form className="card" onSubmit={submit}>
        <div className="row">
          <KeyRound size={26} style={{ color: 'var(--primary-text)' }} />
          <div>
            <h2>Set your password</h2>
            <div className="small muted">
              {me.email} · <span className="role">{me.role_label}</span>
            </div>
          </div>
        </div>
        <div className="small muted">Your account was made with a temporary password. Pick your own: at least 10 characters, not common, not only numbers.</div>
        <Field label="Temporary password">
          <input className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </Field>
        <Field label="New password">
          <input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} minLength={10} required />
        </Field>
        <Field label="New password again">
          <input className="input" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} minLength={10} required />
        </Field>
        {err ? <div className="error-box">{err}</div> : null}
        <button className="btn" disabled={busy}>
          {busy ? 'Saving…' : 'Save and continue'}
        </button>
      </form>
    </div>
  )
}
