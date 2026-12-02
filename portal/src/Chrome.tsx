import { ShieldCheck } from 'lucide-react'

const YEAR = new Date().getFullYear()

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="9" fill="#2F5BEA" />
      <g transform="translate(4.4 4.4) scale(.96)">
        <path d="M17.2 7.4A6.6 6.6 0 1 0 17.2 16.6" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="17.7" cy="12" r="1.9" fill="#F79009" />
      </g>
    </svg>
  )
}

export function Header() {
  return (
    <header className="header">
      <div className="wrap header-in">
        <a className="brand" href="/" aria-label="Curiomate certificate verification, home">
          <Logo />
          <span>Curiomate</span>
        </a>
        <span className="header-tag">
          <ShieldCheck size={16} aria-hidden /> Certificate verification
        </span>
      </div>
    </header>
  )
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-in">
        <span>© {YEAR} Curiomate · Learn to code, one small step a day.</span>
        <span>Certificates are issued by Curiomate and checked live on every visit.</span>
      </div>
    </footer>
  )
}
