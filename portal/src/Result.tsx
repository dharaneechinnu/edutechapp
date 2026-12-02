import { Check, Copy, Download, ExternalLink, RefreshCw, SearchX, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { verify, type Lookup, type Verified } from './api'
import { Search } from './Search'

const longDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '—')

/** LinkedIn's "Add licence or certification" form, filled in. */
function linkedInUrl(c: Verified) {
  const d = c.issued_at ? new Date(c.issued_at) : new Date()
  const q = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: c.course,
    organizationName: 'Curiomate',
    issueYear: String(d.getFullYear()),
    issueMonth: String(d.getMonth() + 1),
    certUrl: window.location.href.split('#')[0],
    certId: c.code,
  })
  return `https://www.linkedin.com/profile/add?${q}`
}

export function Result({ code }: { code: string }) {
  const [state, setState] = useState<Lookup | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const ctrl = new AbortController()
    verify(code, ctrl.signal)
      .then((r) => {
        setState(r)
        document.title = r.kind === 'found' ? `${r.cert.name} · ${r.cert.course} · Curiomate certificate` : 'Certificate not found · Curiomate'
      })
      .catch(() => {})
    return () => ctrl.abort()
  }, [code, attempt])

  if (!state) return <Skeleton />
  if (state.kind === 'error')
    return (
      <Notice icon={<RefreshCw />} tone="neutral" title="We couldn't check this right now" text="Your connection or our service may be down. Try again in a moment.">
        <button className="btn" onClick={() => (setState(null), setAttempt((n) => n + 1))}>
          <RefreshCw size={16} aria-hidden /> Try again
        </button>
      </Notice>
    )
  if (state.kind === 'missing')
    return (
      <Notice icon={<SearchX />} tone="bad" title="No certificate with this ID" text={`We have no certificate ${code}. Check the ID on the certificate and try again. IDs look like CM-7K3D-9QX2.`}>
        <Search initial={code} compact />
      </Notice>
    )
  return <Certificate cert={state.cert} />
}

function Certificate({ cert }: { cert: Verified }) {
  const [copied, setCopied] = useState(false)
  const valid = cert.valid
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href.split('#')[0])
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* clipboard blocked: the address bar still has the link */
    }
  }

  return (
    <section className="wrap result">
      <div className={`banner ${valid ? 'ok' : 'bad'}`} role="status">
        <span className="banner-icon">{valid ? <ShieldCheck aria-hidden /> : <ShieldAlert aria-hidden />}</span>
        <div>
          <b>{valid ? 'Verified certificate' : 'This certificate was revoked'}</b>
          <span>{valid ? 'Issued by Curiomate to the person named below. Checked just now.' : 'Curiomate withdrew this certificate. It is no longer valid.'}</span>
        </div>
      </div>

      <div className="result-grid">
        <figure className={`cert ${valid ? '' : 'void'}`}>
          {cert.image && valid ? (
            <a href={cert.image} target="_blank" rel="noopener noreferrer" aria-label="Open the full-size certificate">
              <img src={cert.image} alt={`Certificate: ${cert.name} completed ${cert.course}`} />
            </a>
          ) : (
            <div className="cert-placeholder">
              <ShieldAlert aria-hidden />
              <span>Revoked</span>
            </div>
          )}
        </figure>

        <aside className="details">
          <p className="eyebrow">Awarded to</p>
          <h1 className="name">{cert.name}</h1>
          <p className="for">
            for completing <b>{cert.course}</b>
          </p>
          <dl>
            <div>
              <dt>Issued</dt>
              <dd>{longDate(cert.issued_at)}</dd>
            </div>
            <div>
              <dt>Certificate ID</dt>
              <dd className="mono">{cert.code}</dd>
            </div>
            <div>
              <dt>Issuer</dt>
              <dd>Curiomate</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd className={valid ? 'good' : 'badtext'}>{valid ? 'Valid' : 'Revoked'}</dd>
            </div>
          </dl>
          {valid ? (
            <div className="actions">
              <a className="btn primary" href={linkedInUrl(cert)} target="_blank" rel="noopener noreferrer">
                <LinkedInMark /> Add to LinkedIn
              </a>
              <button className="btn" onClick={copy}>
                {copied ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />} {copied ? 'Link copied' : 'Copy link'}
              </button>
              {cert.image ? (
                <a className="btn" href={cert.image} download target="_blank" rel="noopener noreferrer">
                  <Download size={17} aria-hidden /> Image
                </a>
              ) : null}
            </div>
          ) : null}
          <a className="small-link" href="/">
            Check another certificate <ExternalLink size={14} aria-hidden />
          </a>
        </aside>
      </div>
    </section>
  )
}

function Notice({ icon, tone, title, text, children }: { icon: React.ReactNode; tone: 'bad' | 'neutral'; title: string; text: string; children?: React.ReactNode }) {
  return (
    <section className="wrap notice">
      <span className={`notice-icon ${tone}`}>{icon}</span>
      <h1>{title}</h1>
      <p className="lede">{text}</p>
      {children}
    </section>
  )
}

function Skeleton() {
  return (
    <section className="wrap result" aria-busy="true" aria-label="Checking the certificate">
      <div className="banner sk" />
      <div className="result-grid">
        <div className="cert sk" style={{ aspectRatio: '297 / 210' }} />
        <div className="details">
          <div className="sk line w40" />
          <div className="sk line big" />
          <div className="sk line w60" />
          <div className="sk line" />
          <div className="sk line" />
        </div>
      </div>
    </section>
  )
}

function LinkedInMark() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
    </svg>
  )
}
