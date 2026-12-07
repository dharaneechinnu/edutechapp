import { useEffect, useRef, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Award, Bell, Bot, Clapperboard, Flame, Home, Library, Search, Settings, Users, Zap } from 'lucide-react'
import { useStore } from '../store'
import { Logo } from './ui'

const learn = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/library', label: 'Library', icon: Library },
  { to: '/reels', label: 'Reels', icon: Clapperboard },
  { to: '/cohorts', label: 'Cohorts', icon: Users },
  { to: '/certificates', label: 'Certificates', icon: Award },
]

/** Sidebar on laptops, top bar and tab bar on phones and tablets. */
export function Shell({ children }: { children: ReactNode }) {
  const { me, data, notifRead } = useStore()
  const unread = data.notifications.filter((n) => !n.read && !notifRead.has(n.id)).length
  const practiseTo = data.exercises[0] ? `/practice/${data.exercises[0].id}` : '/library?tab=practice'
  useShortcuts()

  const item = (to: string, label: string, Icon: typeof Home, end = false, badge = 0) => (
    <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`} title={label}>
      <Icon size={20} />
      <span className="nav-label">{label}</span>
      {badge > 0 && <span className="badge">{badge}</span>}
    </NavLink>
  )

  return (
    <div className="app">
      <aside className="sidebar" aria-label="Main">
        <Logo />
        <NavLink to={practiseTo} className="practise-btn" title="Practise now">
          <Zap size={18} />
          <span>Practise now</span>
        </NavLink>
        <div className="nav-group">Learn</div>
        {learn.map((l) => item(l.to, l.label, l.icon, l.end))}
        <div className="nav-group">You</div>
        {item('/mentor', 'Ask AI mentor', Bot)}
        {item('/search', 'Search', Search)}
        {item('/notifications', 'Notifications', Bell, false, unread)}
        {item('/settings', 'Settings', Settings)}
        <div className="sidebar-foot">
          <span className="stat" title="Day streak">
            <Flame size={18} /> {me.streak}
          </span>
          <span className="stat" title="XP">
            <Zap size={18} style={{ color: 'var(--primary)' }} /> {me.xp} XP
          </span>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <Logo />
          <div className="row" style={{ gap: 8 }}>
            <span className="stat" style={{ marginRight: 6 }}>
              <Flame size={18} /> {me.streak}
            </span>
            <NavLink to="/search" className="icon-btn" aria-label="Search">
              <Search size={18} />
            </NavLink>
            <NavLink to="/notifications" className="icon-btn" aria-label="Notifications" style={{ position: 'relative' }}>
              <Bell size={18} />
              {unread > 0 && <span className="badge" style={{ position: 'absolute', top: -6, right: -6 }}>{unread}</span>}
            </NavLink>
          </div>
        </header>
        {children}
      </div>

      <nav className="tabbar" aria-label="Main">
        <Tab to="/" label="Home" icon={Home} end />
        <Tab to="/library" label="Library" icon={Library} />
        <NavLink to={practiseTo} className="tab-practise" aria-label="Practise now">
          <Zap size={22} />
        </NavLink>
        <Tab to="/reels" label="Reels" icon={Clapperboard} />
        <Tab to="/settings" label="You" icon={Settings} />
      </nav>
    </div>
  )
}

function Tab({ to, label, icon: Icon, end }: { to: string; label: string; icon: typeof Home; end?: boolean }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
      <Icon size={22} />
      {label}
    </NavLink>
  )
}

/** "/" or Ctrl K: search. g then h / l / r: Home, Library, Reels. Ignored while typing. */
function useShortcuts() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const g = useRef(0)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !e.ctrlKey)) {
        e.preventDefault()
        if (pathname !== '/search') navigate('/search')
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'g') {
        g.current = Date.now()
        return
      }
      if (Date.now() - g.current < 1000) {
        const to = { h: '/', l: '/library', r: '/reels' }[e.key]
        if (to) navigate(to)
        g.current = 0
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, pathname])
}
