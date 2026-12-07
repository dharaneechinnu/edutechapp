import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { api } from '../api'
import { useStore } from '../store'
import { Logo, useTitle } from '../components/ui'

export function Login() {
  useTitle('Sign in')
  const [step, setStep] = useState<'phone' | 'otp'>('phone')
  const [phone, setPhone] = useState('')
  const [length, setLength] = useState(4)
  const [demo, setDemo] = useState<string | undefined>()
  const [resendIn, setResendIn] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const valid = /^[6-9]\d{9}$/.test(phone)

  useEffect(() => {
    if (resendIn <= 0) return
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [resendIn])

  const send = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    setError('')
    try {
      const r = await api.requestOtp(phone)
      setLength(r.length || 4)
      setDemo(r.debug_code)
      setResendIn(r.resend_in || 30)
      setStep('otp')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <section className="auth-art">
        <Logo />
        <div className="stack lg">
          <h1 className="display">
            Learn to code,
            <br />
            one small step a day.
          </h1>
          <p className="body">Five-minute lessons, real practice and an AI mentor that knows the lesson you are on. Built for students and freshers starting a tech career.</p>
          <div className="editor" aria-hidden>
            <div className="editor-head">
              <span>● ● ●</span>
              <span>pointers.cpp</span>
            </div>
            <div className="editor-body">
              <div><span className="ln">01</span><span style={{ color: '#8f8978' }}>// lesson 03 · pointers, visually</span></div>
              <div><span className="ln">02</span>int x = 7;</div>
              <div><span className="ln">03</span>int* p = &amp;x; <span className="note">← p holds the address</span></div>
              <div><span className="ln">04</span>cout &lt;&lt; *p; <span className="note">← prints 7</span></div>
              <div><span className="ln">05</span><span className="cursor" /></div>
            </div>
          </div>
        </div>
        <div className="tracks">
          <span>C++</span>
          <span>DSA</span>
          <span>Python</span>
          <span>SQL</span>
          <span>Full stack</span>
          <span>AI</span>
        </div>
      </section>

      <section className="auth-form">
        {step === 'phone' ? (
          <form className="stack" onSubmit={send}>
            <div className="stack sm">
              <h2 className="h1">Sign in to Curiomate</h2>
              <p className="small">Sign in or sign up with your mobile number. No password needed.</p>
            </div>
            <label className="field">
              <span className="label">Mobile number</span>
              <div className="input-group">
                <span className="prefix">+91</span>
                <input
                  className="input"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="98765 43210"
                  value={phone}
                  autoFocus
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                />
              </div>
            </label>
            {error ? <p className="small" style={{ color: 'var(--danger)' }} role="alert">{error}</p> : <p className="caption">We’ll send a 4-digit code by SMS.</p>}
            <button className="btn block" disabled={!valid || busy}>
              {busy ? 'Sending code…' : 'Get OTP'} <ArrowRight size={18} />
            </button>
            <button type="button" className="link-btn" style={{ alignSelf: 'center' }} onClick={() => setPhone('9876543210')}>
              Use demo number
            </button>
            <p className="caption" style={{ textAlign: 'center' }}>By continuing you agree to our Terms and Privacy Policy.</p>
          </form>
        ) : (
          <OtpStep
            phone={phone}
            length={length}
            demo={demo}
            resendIn={resendIn}
            onBack={() => {
              setStep('phone')
              setError('')
            }}
            onResend={() => void send()}
          />
        )}
      </section>
    </div>
  )
}

function OtpStep({ phone, length, demo, resendIn, onBack, onResend }: { phone: string; length: number; demo?: string; resendIn: number; onBack: () => void; onResend: () => void }) {
  const { signedIn } = useStore()
  const [digits, setDigits] = useState<string[]>(() => Array(length).fill(''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const boxes = useRef<(HTMLInputElement | null)[]>([])

  const verify = async (code: string) => {
    setBusy(true)
    setError('')
    try {
      const r = await api.verifyOtp(phone, code)
      await signedIn({ access: r.access, refresh: r.refresh }, r.user)
    } catch (err) {
      setError((err as Error).message)
      setDigits(Array(length).fill(''))
      boxes.current[0]?.focus()
      setBusy(false)
    }
  }

  const set = (i: number, v: string) => {
    const next = [...digits]
    next[i] = v
    setDigits(next)
    if (v && i < length - 1) boxes.current[i + 1]?.focus()
    if (next.every(Boolean)) void verify(next.join(''))
  }
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) boxes.current[i - 1]?.focus()
  }
  const onPaste = (e: ClipboardEvent) => {
    const code = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length)
    if (code.length !== length) return
    e.preventDefault()
    setDigits(code.split(''))
    void verify(code)
  }

  return (
    <div className="stack">
      <button className="link-btn row" style={{ gap: 6, alignSelf: 'flex-start' }} onClick={onBack}>
        <ArrowLeft size={16} /> Change number
      </button>
      <div className="stack sm">
        <h2 className="h1">Enter the code</h2>
        <p className="small">We sent a {length}-digit code to +91 {phone}.</p>
      </div>
      {demo && (
        <p className="demo-code">
          Development code: <strong className="mono">{demo}</strong>
        </p>
      )}
      <div className="otp-boxes" onPaste={onPaste}>
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              boxes.current[i] = el
            }}
            value={d}
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            aria-label={`Digit ${i + 1}`}
            maxLength={1}
            autoFocus={i === 0}
            disabled={busy}
            onChange={(e) => set(i, e.target.value.replace(/\D/g, '').slice(-1))}
            onKeyDown={(e) => onKey(i, e)}
          />
        ))}
      </div>
      {error && <p className="small" style={{ color: 'var(--danger)' }} role="alert">{error}</p>}
      {busy && <p className="small">Checking…</p>}
      <p className="small">
        Didn’t get it?{' '}
        {resendIn > 0 ? (
          <span>Send again in {resendIn}s</span>
        ) : (
          <button className="link-btn" onClick={onResend}>
            Send again
          </button>
        )}
      </p>
    </div>
  )
}
