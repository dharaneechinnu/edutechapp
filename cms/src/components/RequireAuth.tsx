import { useEffect } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { auth, onSignedOut } from '../api'

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    onSignedOut.current = () => navigate('/login', { replace: true })
  }, [navigate])
  if (!auth.get()) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}
