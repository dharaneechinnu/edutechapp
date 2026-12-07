import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { login } from '../api/client'
import { Logo } from '../components/Layout'
import { Field } from '../components/ui'

export default function Login() {
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(username.trim(), password)
      navigate(from, { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <div className="login-head">
        <Logo size={36} />
        <h1>Sign in to Curiomate CMS</h1>
        <p className="muted">For Curiomate staff. Learners sign in on the app.</p>
      </div>
      <form className="card" onSubmit={submit}>
        <div className="row">
          <Logo size={38} />
          <div>
            <h2>Curiomate CMS</h2>
            <div className="small muted">Staff sign in</div>
          </div>
        </div>
        <Field label="Username">
          <input className="input" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
        </Field>
        <Field label="Password">
          <div className="pw">
            <input className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </Field>
        {error ? <div className="error-box" role="alert">{error}</div> : null}
        <button className="btn" disabled={busy} style={{ height: 36 }}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="small muted login-foot">Forgot your password? Ask a team admin to reset it.</p>
    </div>
  )
}
