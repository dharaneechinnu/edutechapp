import { Bell, BookOpen, FileText, Film, Flag, Languages, LayoutDashboard, LogOut, MessageCircle, Monitor, Moon, PlayCircle, ShieldCheck, Sun, Users, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { auth } from '../api'
import { applyTheme, readTheme, THEME_KEY, type Theme } from '../theme'
import { Seg } from './ui'


const NAV = [
  { group: null, items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    group: 'Content',
    items: [
      { to: '/courses', label: 'Courses', icon: BookOpen },
      { to: '/reels', label: 'Reels', icon: Film },
      { to: '/activities', label: 'Activities', icon: Zap },
      { to: '/videos', label: 'Videos', icon: PlayCircle },
      { to: '/notes', label: 'Notes', icon: FileText },
    ],
  },
  {
    group: 'People',
    items: [
      { to: '/comments', label: 'Comments', icon: MessageCircle },
      { to: '/learners', label: 'Learners', icon: Users },
      { to: '/notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    group: 'Settings',
    items: [
      { to: '/flags', label: 'Feature flags', icon: Flag },
      { to: '/languages', label: 'Languages', icon: Languages },
      { to: '/security', label: 'Login & security', icon: ShieldCheck },
    ],
  },
]

export function Logo({ size = 30 }: { size?: number }) {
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

export function Layout() {
  const navigate = useNavigate()
  const [theme, setTheme] = useState<Theme>(readTheme)
  const user = auth.get()?.user

  useEffect(() => {
    applyTheme(theme)
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      /* ignore */
    }
  }, [theme])

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <Logo />
          Curiomate <small>CMS</small>
        </div>
        <nav className="nav" aria-label="Main">
          {NAV.map((g) => (
            <div key={g.group ?? 'top'} style={{ display: 'contents' }}>
              {g.group ? <div className="nav-group">{g.group}</div> : null}
              {g.items.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} end={to === '/'} title={label}>
                  <Icon size={18} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <Seg
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'light', label: <Sun size={15} aria-label="Light" /> },
              { value: 'dark', label: <Moon size={15} aria-label="Dark" /> },
              { value: 'system', label: <Monitor size={15} aria-label="System" /> },
            ]}
          />
          <div className="row">
            <div className="grow who">
              <div style={{ fontWeight: 700 }} className="truncate">
                {user?.name ?? 'Admin'}
              </div>
              <div className="small muted truncate">{user?.email}</div>
            </div>
            <button
              className="icon-btn"
              title="Log out"
              aria-label="Log out"
              onClick={() => {
                auth.set(null)
                navigate('/login', { replace: true })
              }}
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
