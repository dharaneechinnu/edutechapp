import {
  Award,
  Bell,
  BookOpen,
  Bot,
  ChevronRight,
  ChevronsUpDown,
  CornerDownLeft,
  FileText,
  Film,
  Flag,
  Languages,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  Monitor,
  Moon,
  PanelLeft,
  PlayCircle,
  Search,
  ShieldCheck,
  Sun,
  UserCog,
  Users,
  UsersRound,
  X,
  Zap,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { auth } from '../api'
import { applyTheme, readTheme, THEME_KEY, type Theme } from '../theme'
import { useSession, type Area } from '../useSession'
import { Seg } from './ui'

type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; area: Area; desc: string }
const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Overview',
    items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, area: 'dashboard', desc: 'Learners, engagement and content at a glance.' }],
  },
  {
    group: 'Content',
    items: [
      { to: '/courses', label: 'Courses', icon: BookOpen, area: 'content', desc: 'Courses, their modules and lessons, in every language.' },
      { to: '/reels', label: 'Reels', icon: Film, area: 'content', desc: 'Short videos in the Reels feed.' },
      { to: '/activities', label: 'Activities', icon: Zap, area: 'content', desc: 'Quizzes, code exercises, flashcards and interactive lessons.' },
      { to: '/certificates', label: 'Certificates', icon: Award, area: 'content', desc: 'Certificate designs and the certificates learners have earned.' },
      { to: '/videos', label: 'Videos', icon: PlayCircle, area: 'content', desc: 'Every lesson video across all courses.' },
      { to: '/notes', label: 'Notes', icon: FileText, area: 'content', desc: 'Lesson notes and cheat sheets.' },
    ],
  },
  {
    group: 'People',
    items: [
      { to: '/learners', label: 'Learners', icon: Users, area: 'learners', desc: 'Everyone who has signed up, with their progress.' },
      { to: '/cohorts', label: 'Cohorts', icon: UsersRound, area: 'content', desc: 'Batches with their own schedule, sessions and join codes.' },
      { to: '/comments', label: 'Comments', icon: MessageCircle, area: 'comments', desc: 'Review and moderate learner comments.' },
    ],
  },
  {
    group: 'Engagement',
    items: [
      { to: '/notifications', label: 'Notifications', icon: Bell, area: 'content', desc: 'Notifications shown in the app’s inbox.' },
      { to: '/messages', label: 'In-app messages', icon: Megaphone, area: 'content', desc: 'Popups, banners and full-page messages, with targeting.' },
      { to: '/ai-mentor', label: 'AI mentor', icon: Bot, area: 'content', desc: 'The mentor’s persona, AI providers and usage.' },
    ],
  },
  {
    group: 'Settings',
    items: [
      { to: '/team', label: 'Team', icon: UserCog, area: 'team', desc: 'Staff accounts and what each role can do.' },
      { to: '/flags', label: 'Feature flags', icon: Flag, area: 'settings', desc: 'Turn app features on or off without a release.' },
      { to: '/languages', label: 'Languages', icon: Languages, area: 'settings', desc: 'Languages learners can pick, and translation progress.' },
      { to: '/security', label: 'Login & security', icon: ShieldCheck, area: 'settings', desc: 'How learners sign in, OTP and SMS settings.' },
    ],
  },
]
const ALL = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })))
const RAIL_KEY = 'curiomate.cms.rail'

function matchRoute(pathname: string) {
  return ALL.find((i) => (i.to === '/' ? pathname === '/' : pathname === i.to || pathname.startsWith(`${i.to}/`)))
}

/** Page title and one-line description, taken from the navigation so every page explains itself the same way. */
export function PageTitle({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const here = matchRoute(pathname)
  return (
    <div className="page-title">
      <h1>{children}</h1>
      {here?.desc ? <p>{here.desc}</p> : null}
    </div>
  )
}

export function Logo({ size = 28 }: { size?: number }) {
  // Same mark as the learner app: an open bracket "c" with a vermilion cursor, on an ink tile.
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="7" style={{ fill: 'var(--logo-tile)' }} />
      <path d="M19.5 10.2A7.2 7.2 0 1 0 19.5 21.8" fill="none" style={{ stroke: 'var(--logo-mark)' }} strokeWidth="3" strokeLinecap="round" />
      <rect x="21.2" y="13.2" width="3.4" height="5.6" rx="0.6" fill="#E4572E" />
    </svg>
  )
}

export function Layout() {
  const navigate = useNavigate()
  const [theme, setTheme] = useState<Theme>(readTheme)
  const { me, can } = useSession()
  const { pathname } = useLocation()
  const [menu, setMenu] = useState(false)
  const [userMenu, setUserMenu] = useState(false)
  const [cmd, setCmd] = useState(false)
  const [rail, setRail] = useState(() => {
    try {
      return localStorage.getItem(RAIL_KEY) === '1'
    } catch {
      return false
    }
  })
  const here = matchRoute(pathname)
  const nav = useMemo(() => NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(i.area)) })).filter((g) => g.items.length), [can])
  const initials = (me.name || me.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')

  useEffect(() => {
    document.title = here ? `${here.label} · Curiomate CMS` : 'Curiomate CMS'
  }, [here])

  useEffect(() => {
    applyTheme(theme)
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      /* ignore */
    }
  }, [theme])

  useEffect(() => {
    try {
      localStorage.setItem(RAIL_KEY, rail ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [rail])

  // ⌘K / Ctrl K opens search, [ collapses the sidebar, Esc closes whatever is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmd((v) => !v)
      } else if (e.key === '[' && !typing && !e.metaKey && !e.ctrlKey) {
        setRail((v) => !v)
      } else if (e.key === 'Escape') {
        setMenu(false)
        setUserMenu(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const logOut = () => {
    auth.set(null)
    navigate('/login', { replace: true })
  }

  return (
    <>
      <div className={`shell ${rail ? 'rail' : ''}`}>
        {menu ? <div className="overlay nav-overlay" onClick={() => setMenu(false)} /> : null}
        <aside id="sidebar" className={`sidebar ${menu ? 'open' : ''}`} aria-label="Sidebar">
          <div className="brand">
            <Logo />
            <span className="brand-text">
              Curiomate <small>CMS</small>
            </span>
            <button className="icon-btn menu-close" onClick={() => setMenu(false)} aria-label="Close menu">
              <X size={18} />
            </button>
          </div>
          <button className="sb-search" onClick={() => setCmd(true)} title="Search (Ctrl K)" aria-label="Search pages">
            <Search size={15} />
            <span>Search…</span>
            <kbd>⌘K</kbd>
          </button>
          <nav className="nav" aria-label="Main">
            {nav.map((g, gi) => (
              <div key={g.group} style={{ display: 'contents' }}>
                {gi ? <div className="nav-group">{g.group}</div> : null}
                {gi ? <div className="nav-sep" /> : null}
                {g.items.map(({ to, label, icon: Icon }) => (
                  <NavLink key={to} to={to} end={to === '/'} title={rail ? label : undefined} onClick={() => setMenu(false)}>
                    <Icon size={16} />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
          <div className="sidebar-foot">
            {userMenu ? (
              <>
                <div style={{ position: 'fixed', inset: 0, zIndex: 59 }} onClick={() => setUserMenu(false)} />
                <div className="menu" role="menu">
                  <div className="menu-head">
                    <div style={{ fontWeight: 600 }} className="truncate">{me.name}</div>
                    <div className="small muted truncate">{me.email}</div>
                    <span className="role" style={{ marginTop: 6 }}>{me.role_label}</span>
                  </div>
                  <div className="menu-label">Theme</div>
                  <div style={{ padding: '2px 8px 6px' }}>
                    <Seg
                      value={theme}
                      onChange={setTheme}
                      options={[
                        { value: 'light', label: <><Sun size={14} /> Light</> },
                        { value: 'dark', label: <><Moon size={14} /> Dark</> },
                        { value: 'system', label: <><Monitor size={14} /> Auto</> },
                      ]}
                    />
                  </div>
                  <div className="menu-sep" />
                  <button className="menu-item danger" role="menuitem" onClick={logOut}>
                    <LogOut size={15} /> Log out
                  </button>
                </div>
              </>
            ) : null}
            <button className="user-btn" onClick={() => setUserMenu((v) => !v)} aria-expanded={userMenu} aria-haspopup="menu" title={rail ? me.name : undefined}>
              <span className="avatar">{initials}</span>
              <span className="grow user-meta">
                <span className="truncate" style={{ display: 'block', fontWeight: 600, fontSize: 13.5 }}>{me.name}</span>
                <span className="truncate small muted" style={{ display: 'block' }}>{me.role_label}</span>
              </span>
              <ChevronsUpDown size={15} className="user-meta" style={{ color: 'var(--dim)' }} />
            </button>
          </div>
        </aside>

        <div className="main-col">
          <header className="appbar">
            <button className="icon-btn menu-btn" onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu} aria-controls="sidebar">
              <Menu size={18} />
            </button>
            <button className="icon-btn collapse-btn" onClick={() => setRail((v) => !v)} aria-label={rail ? 'Expand sidebar' : 'Collapse sidebar'} title={`${rail ? 'Expand' : 'Collapse'} sidebar  [`}>
              <PanelLeft size={17} />
            </button>
            <nav className="crumbs grow" aria-label="Breadcrumb">
              {here && here.to !== '/' ? (
                <>
                  <span className="hide-sm">{here.group}</span>
                  <ChevronRight size={14} className="hide-sm" />
                </>
              ) : null}
              <b className="truncate">{here?.label ?? 'Curiomate CMS'}</b>
            </nav>
            <button className="btn outline sm appbar-search" onClick={() => setCmd(true)} aria-label="Search pages">
              <Search size={14} />
              <span className="hide-sm">Search</span>
              <kbd>⌘K</kbd>
            </button>
          </header>
          <main className="main">
            <Outlet />
          </main>
        </div>
      </div>
      {cmd ? <CommandPalette items={nav.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })))} onClose={() => setCmd(false)} /> : null}
    </>
  )
}

function CommandPalette({ items, onClose }: { items: (NavItem & { group: string })[]; onClose: () => void }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const found = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return items
    return items.filter((x) => `${x.label} ${x.group} ${x.desc}`.toLowerCase().includes(t))
  }, [q, items])
  const go = (to: string) => {
    navigate(to)
    onClose()
  }

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [i])

  return (
    <>
      <div className="overlay" style={{ zIndex: 69 }} onClick={onClose} />
      <div className="cmd" role="dialog" aria-modal="true" aria-label="Search">
        <div className="cmd-input">
          <Search size={17} />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setI(0)
            }}
            placeholder="Jump to a page…"
            aria-label="Search pages"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmd-list"
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setI((v) => Math.min(v + 1, found.length - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setI((v) => Math.max(v - 1, 0))
              } else if (e.key === 'Enter' && found[i]) {
                go(found[i].to)
              } else if (e.key === 'Escape') {
                onClose()
              }
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="cmd-list" id="cmd-list" role="listbox" ref={listRef}>
          {found.length ? (
            found.map((x, k) => (
              <div key={x.to} className="cmd-item" role="option" aria-selected={k === i} onMouseMove={() => setI(k)} onClick={() => go(x.to)}>
                <x.icon size={16} style={{ color: 'var(--dim)' }} />
                {x.label}
                <small>{x.group}</small>
              </div>
            ))
          ) : (
            <div className="empty" style={{ padding: 28 }}>No page called “{q}”.</div>
          )}
        </div>
        <div className="cmd-foot">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> to move
          </span>
          <span>
            <kbd>
              <CornerDownLeft size={10} />
            </kbd>{' '}
            to open
          </span>
        </div>
      </div>
    </>
  )
}
