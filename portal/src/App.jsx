import { Suspense, lazy } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout'
import { Button, Empty, Spinner } from './components/ui'
import { CrmViewPage, ForgotPage, LoginPage, ResetPage } from './pages/auth/SignIn'
import RegisterPage from './pages/auth/RegisterPage'
import { useSession } from './utils/Session'

const PAGES = [
  ['/', lazy(() => import('./pages/DashboardPage'))],
  ['/accounts', lazy(() => import('./pages/AccountsPage'))],
  ['/profile', lazy(() => import('./pages/profile/ProfilePage'))],
  ['/documents', lazy(() => import('./pages/profile/DocumentsPage'))],
  ['/questionnaire', lazy(() => import('./pages/profile/QuestionnairePage'))],
  ['/requests', lazy(() => import('./pages/profile/RequestsPage'))],
  ['/trades', lazy(() => import('./pages/experts/TradesPage'))],
  ['/experts', lazy(() => import('./pages/experts/ExpertsPage'))],
  ['/funds', lazy(() => import('./pages/funds/FundsPage'))],
  ['/history', lazy(() => import('./pages/funds/HistoryPage'))],
  ['/payment-details', lazy(() => import('./pages/funds/PaymentDetailsPage'))],
  ['/platforms', lazy(() => import('./pages/PlatformsPage'))],
  ['/contact', lazy(() => import('./pages/ContactPage'))],
]

function SignedIn() {
  const { me } = useSession()
  const from = useLocation()
  return me ? <AppLayout /> : <Navigate to="/login" replace state={{ from: from.pathname }} />
}

function SignedOut() {
  const { me } = useSession()
  const { state } = useLocation()
  return me ? <Navigate to={state?.from ?? '/'} replace /> : <Outlet />
}

export default function App() {
  const { state, start, t, config } = useSession()
  if (state === 'loading') return <Spinner />
  if (state === 'offline') return <Empty><p role="alert">{t('The server cannot be reached.')}</p><Button onClick={start}>{t('Try again')}</Button></Empty>
  return (
    <Routes>
      <Route element={<SignedOut />}><Route path="/login" element={<LoginPage />} /><Route path="/register" element={config.registration_open ? <RegisterPage /> : <Navigate to="/login" replace />} /><Route path="/forgot-password" element={<ForgotPage />} /></Route>
      <Route path="/reset-password" element={<ResetPage />} /><Route path="/crm-view" element={<CrmViewPage />} />
      <Route element={<SignedIn />}>{PAGES.map(([path, Page]) => <Route key={path} path={path} element={<Suspense fallback={<Spinner />}><Page /></Suspense>} />)}<Route path="*" element={<Navigate to="/" replace />} /></Route>
    </Routes>
  )
}
