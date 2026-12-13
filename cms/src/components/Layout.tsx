import {
  ChevronRight,
  ChevronsUpDown,
  CornerDownLeft,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeft,
  Search,
  Sun,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { auth } from '../api/client'
import { applyTheme, readTheme, THEME_KEY, type Theme } from '../lib/theme'
import { matchRoute, NAV, type NavItem } from '../config/nav'
import { useSession } from '../session/useSession'
import { EditorBar, type OpenEditor } from '../lib/editorBar'
import { Confirm, Seg } from './ui'

const RAIL_KEY = 'curiomate.cms.rail'

/** Page title and one-line description, taken from the navigation so every page explains itself the same way. */
export function PageTitle({ children, desc }: { children: ReactNode; /** A longer explanation, in place of the navigation's one-liner. */ desc?: ReactNode }) {
  const { pathname } = useLocation()
  const here = matchRoute(pathname)
  const text = desc ?? here?.desc
  return (
    <div className="page-title">
      <h1>{children}</h1>
      {text ? <p>{text}</p> : null}
    </div>
  )
}

export function Logo({ size = 28 }: { size?: number }) {
  // Same mark as the learner app: an open bracket "c" with a vermilion cursor, on an ink tile.
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="9" fill="#0A6B4B" />
      <g transform="translate(4.4 4.4) scale(.96)">
        <path d="M17.2 7.4A6.6 6.6 0 1 0 17.2 16.6" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="17.7" cy="12" r="1.9" fill="#FFB020" />
      </g>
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
  const [editor, setEditor] = useState<OpenEditor | null>(null)
  const [leaveTo, setLeaveTo] = useState<string | null>(null)
  const here = matchRoute(pathname)
  const nav = useMemo(() => NAV.map((g) => ({ ...g, items: g.items.filter((i) => can(i.area)) })).filter((g) => g.items.length), [can])
  const initials = (me.name || me.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')

  useEffect(() => {
    const item = typeof editor?.title === 'string' ? `${editor.title} · ` : ''
    document.title = here ? `${item}${here.label} · Curiomate CMS` : 'Curiomate CMS'
  }, [here, editor?.title])

  /**
   * Going somewhere else while an item is open: the same page just closes the editor,
   * another page asks first when there are unsaved changes.
   */
  const go = useCallback(
    (to: string, e?: MouseEvent) => {
      setMenu(false)
      if (!editor) {
        // Links navigate by themselves; the search palette calls this with no event.
        if (!e) navigate(to)
        return
      }
      e?.preventDefault()
      if (matchRoute(to)?.to === here?.to) editor.back()
      else if (editor.dirty) setLeaveTo(to)
      else navigate(to)
    },
    [editor, here, navigate],
  )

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

  // ⌘K / Ctrl K opens search, [ or Ctrl B folds the sidebar, Esc closes whatever is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmd((v) => !v)
      } else if ((e.key === '[' && !typing && !e.metaKey && !e.ctrlKey) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b' && !(e.target instanceof HTMLElement && e.target.isContentEditable))) {
        // Ctrl/⌘ B as well as [, so the sidebar folds from inside a text field too.
        e.preventDefault()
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
                  <NavLink key={to} to={to} end={to === '/'} title={rail ? label : undefined} onClick={(e) => go(to, e)}>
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
            <button className="icon-btn collapse-btn" onClick={() => setRail((v) => !v)} aria-label={rail ? 'Expand sidebar' : 'Collapse sidebar'} title={`${rail ? 'Expand' : 'Collapse'} sidebar  (Ctrl B)`}>
              <PanelLeft size={17} />
            </button>
            <nav className="crumbs grow" aria-label="Breadcrumb">
              {here && here.to !== '/' ? (
                <>
                  <span className="hide-sm">{here.group}</span>
                  <ChevronRight size={14} className="hide-sm" />
                </>
              ) : null}
              {editor ? (
                <>
                  <button className="crumb-link" onClick={editor.back}>
                    {here?.label}
                  </button>
                  <ChevronRight size={14} className="hide-sm" />
                  {editor.crumb ? (
                    <>
                      <button className="crumb-link hide-sm" onClick={editor.crumb.go}>
                        {editor.crumb.label}
                      </button>
                      <ChevronRight size={14} className="hide-sm" />
                    </>
                  ) : null}
                  <b className="truncate hide-sm" aria-current="page">{editor.title}</b>
                </>
              ) : (
                <b className="truncate" aria-current="page">{here?.label ?? 'Curiomate CMS'}</b>
              )}
            </nav>
            <button className="btn outline sm appbar-search" onClick={() => setCmd(true)} aria-label="Search pages">
              <Search size={14} />
              <span className="hide-sm">Search</span>
              <kbd>⌘K</kbd>
            </button>
          </header>
          <main className="main">
            <EditorBar.Provider value={setEditor}>
              <Outlet />
            </EditorBar.Provider>
          </main>
        </div>
      </div>
      {cmd ? <CommandPalette items={nav.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })))} onGo={go} onClose={() => setCmd(false)} /> : null}
      {leaveTo ? (
        <Confirm
          title="Discard your changes?"
          text="You have edits that aren't saved yet."
          action="Discard and leave"
          cancel="Keep editing"
          onYes={() => {
            const to = leaveTo
            setLeaveTo(null)
            navigate(to)
          }}
          onNo={() => setLeaveTo(null)}
        />
      ) : null}
    </>
  )
}

function CommandPalette({ items, onGo, onClose }: { items: (NavItem & { group: string })[]; onGo: (to: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const found = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return items
    return items.filter((x) => `${x.label} ${x.group} ${x.desc}`.toLowerCase().includes(t))
  }, [q, items])
  const go = (to: string) => {
    onClose()
    onGo(to)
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
