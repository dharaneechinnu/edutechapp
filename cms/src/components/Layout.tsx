import { Bell, BookOpen, FileText, Film, Flag, Languages, LayoutDashboard, LogOut, MessageCircle, Monitor, Moon, PlayCircle, ShieldCheck, Sun, UserCog, Users, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { auth } from '../api'
import { useSession, type Area } from '../useSession'
import { applyTheme, readTheme, THEME_KEY, type Theme } from '../theme'
import { Seg } from './ui'


type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; area: Area }
const NAV: { group: string | null; items: NavItem[] }[] = [
  { group: null, items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, area: 'dashboard' }] },
  {
    group: 'Content',
    items: [
      { to: '/courses', label: 'Courses', icon: BookOpen, area: 'content' },
      { to: '/reels', label: 'Reels', icon: Film, area: 'content' },
      { to: '/activities', label: 'Activities', icon: Zap, area: 'content' },
      { to: '/videos', label: 'Videos', icon: PlayCircle, area: 'content' },
      { to: '/notes', label: 'Notes', icon: FileText, area: 'content' },
    ],
  },
  {
    group: 'People',
    items: [
      { to: '/comments', label: 'Comments', icon: MessageCircle, area: 'comments' },
      { to: '/learners', label: 'Learners', icon: Users, area: 'learners' },
      { to: '/notifications', label: 'Notifications', icon: Bell, area: 'content' },
    ],
  },
  {
    group: 'Settings',
    items: [
      { to: '/team', label: 'Team', icon: UserCog, area: 'team' },
      { to: '/flags', label: 'Feature flags', icon: Flag, area: 'settings' },
      { to: '/languages', label: 'Languages', icon: Languages, area: 'settings' },
      { to: '/security', label: 'Login & security', icon: ShieldCheck, area: 'settings' },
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
  const { me, can } = useSession()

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
          {NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(i.area)) })).filter((g) => g.items.length).map((g) => (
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
                {me.name}
              </div>
              <div className="small muted truncate">{me.email}</div>
              <span className="role" style={{ marginTop: 4 }}>{me.role_label}</span>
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
