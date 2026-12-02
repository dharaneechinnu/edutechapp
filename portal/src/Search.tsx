import { ArrowRight, BadgeCheck, CalendarCheck, Fingerprint } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatCode, isCode } from './api'
import { go } from './nav'

/** Home: type a certificate ID to check it. */
export function Search({ initial = '', compact = false }: { initial?: string; compact?: boolean }) {
  const [code, setCode] = useState(initial)
  const [touched, setTouched] = useState(false)
  const ok = isCode(code)
  useEffect(() => {
    if (!compact) document.title = 'Verify a certificate · Curiomate'
  }, [compact])

  const form = (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault()
        setTouched(true)
        if (ok) go(`/c/${code}`)
      }}
    >
      <label htmlFor="code" className="sr-only">
        Certificate ID
      </label>
      <input
        id="code"
        className="search-input"
        value={code}
        onChange={(e) => setCode(formatCode(e.target.value))}
        placeholder="CM-7K3D-9QX2"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        inputMode="text"
        aria-invalid={touched && !ok}
        aria-describedby="code-help"
        autoFocus={!compact}
      />
      <button className="btn primary" type="submit">
        Verify <ArrowRight size={18} aria-hidden />
      </button>
      <p id="code-help" className={`help ${touched && !ok ? 'bad' : ''}`}>
        {touched && !ok ? 'Enter the full ID, like CM-7K3D-9QX2.' : 'The ID is printed at the bottom of the certificate.'}
      </p>
    </form>
  )

  if (compact) return form
  return (
    <section className="wrap hero">
      <p className="eyebrow">Curiomate certificates</p>
      <h1>Check that a certificate is real</h1>
      <p className="lede">Curiomate gives certificates to people who finish a coding course: C++ & DSA, Python, SQL, full-stack web, AI engineering. Enter the certificate ID to see who earned it and when.</p>
      {form}
      <ul className="facts">
        <li>
          <BadgeCheck aria-hidden />
          <div>
            <b>Checked live</b>
            <span>Each lookup asks Curiomate's records directly, so a revoked certificate shows as revoked.</span>
          </div>
        </li>
        <li>
          <Fingerprint aria-hidden />
          <div>
            <b>One ID per certificate</b>
            <span>Every certificate has its own ID. It can't be reused for another person or course.</span>
          </div>
        </li>
        <li>
          <CalendarCheck aria-hidden />
          <div>
            <b>Course and date</b>
            <span>See the course that was completed and the day the certificate was issued.</span>
          </div>
        </li>
      </ul>
    </section>
  )
}
