import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../utils/AuthContext'
import Spinner from '../ui/Spinner'

export default function ProtectedRoute({ feature }) {
  const { user, ready, can } = useAuth()
  const location = useLocation()
  if (!ready) return <Spinner />
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />
  if (!can(feature)) return <div className="card"><h4>Your department does not have access to this section.</h4></div>
  return <Outlet />
}
