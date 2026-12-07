import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Shell } from './components/Shell'
import { Spinner, Toast } from './components/ui'
import { useStore } from './store'
import { Login } from './pages/Login'
import { Home } from './pages/Home'
import { LibraryPage } from './pages/Library'
import { CoursePage } from './pages/Course'
import { Watch } from './pages/Watch'
import { NotePage } from './pages/Note'
import { Practice } from './pages/Practice'
import { Reels } from './pages/Reels'
import { Certificates } from './pages/Certificates'
import { Cohorts, CohortPage } from './pages/Cohorts'
import { Mentor } from './pages/Mentor'
import { Notifications } from './pages/Notifications'
import { SettingsPage } from './pages/Settings'
import { SearchPage } from './pages/Search'

export function App() {
  const { status, error, reload, logOut } = useStore()
  const { pathname } = useLocation()
  useEffect(() => window.scrollTo(0, 0), [pathname])

  if (status === 'signedOut')
    return (
      <>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="*" element={<Navigate to="/login" replace state={{ from: pathname }} />} />
        </Routes>
        <Toast />
      </>
    )
  if (status === 'loading') return <Spinner label="Loading your courses" />
  if (status === 'error')
    return (
      <div className="center-screen">
        <div className="stack" style={{ alignItems: 'center', maxWidth: 420 }}>
          <h1 className="h2">We couldn’t load Curiomate</h1>
          <p className="small">{error}</p>
          <div className="row">
            <button className="btn" onClick={() => void reload()}>Try again</button>
            <button className="btn ghost" onClick={() => void logOut()}>Sign out</button>
          </div>
        </div>
      </div>
    )

  return (
    <>
      <Shell>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<AfterLogin />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/courses/:id" element={<CoursePage />} />
          <Route path="/watch/:id" element={<Watch />} />
          <Route path="/notes/:id" element={<NotePage />} />
          <Route path="/practice/:id" element={<Practice />} />
          <Route path="/reels" element={<Reels />} />
          <Route path="/certificates" element={<Certificates />} />
          <Route path="/cohorts" element={<Cohorts />} />
          <Route path="/cohorts/:id" element={<CohortPage />} />
          <Route path="/mentor" element={<Mentor />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Shell>
      <Toast />
    </>
  )
}

function NotFound() {
  return (
    <div className="center-screen">
      <div className="stack sm" style={{ alignItems: 'center' }}>
        <h1 className="h1">Page not found</h1>
        <p className="small">That link doesn’t go anywhere.</p>
        <a className="btn" href="/">Go home</a>
      </div>
    </div>
  )
}

/** After signing in, go back to the page the learner first opened. */
function AfterLogin() {
  const from = (useLocation().state as { from?: string } | null)?.from
  return <Navigate to={from && from !== '/login' ? from : '/'} replace />
}
