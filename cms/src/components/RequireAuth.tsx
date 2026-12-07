import { useEffect, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { auth, onSignedOut } from '../api/client'
import SetPassword from '../pages/SetPassword'
import { SessionProvider } from '../session/SessionProvider'
import { useCan, type Area } from '../session/useSession'
import { Spinner } from './ui'

/** Signed in → load my role. New team members must set their own password before anything else. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    onSignedOut.current = () => navigate('/login', { replace: true })
  }, [navigate])
  if (!auth.get()) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return (
    <SessionProvider
      loading={<Spinner />}
      error={(msg) => (
        <div className="login">
          <div className="card">
            <div className="error-box">{msg}</div>
            <button className="btn" onClick={() => (auth.set(null), navigate('/login', { replace: true }))}>
              Sign in again
            </button>
          </div>
        </div>
      )}
    >
      {(me) => (me.must_change_password ? <SetPassword /> : children)}
    </SessionProvider>
  )
}

/** Pages a role can't open send it back to the dashboard (the API refuses them anyway). */
export function Guard({ area, children }: { area: Area; children: ReactNode }) {
  return useCan(area) ? <>{children}</> : <Navigate to="/" replace />
}
