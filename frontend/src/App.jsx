import { Suspense, lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/auth/ProtectedRoute'
import AppLayout from './components/layout/AppLayout'
import Spinner from './components/ui/Spinner'
import LoginPage from './pages/auth/LoginPage'
import NotFoundPage from './pages/NotFoundPage'

const CompanyAccounts = lazy(() => import('./pages/funding/CompanyAccountsPage'))

// path, page, permission needed to open it
const PAGES = [
  ['', lazy(() => import('./pages/DashboardPage')), 'Operations Dashboard Page'],
  ['profile', lazy(() => import('./pages/ProfilePage'))],
  ['notifications', lazy(() => import('./pages/NotificationsPage'))],
  ['sales-dashboard', lazy(() => import('./pages/SalesDashboardPage')), 'Sales Dashboard Page'],
  ['reminders', lazy(() => import('./pages/clients/RemindersPage')), 'Client Portal Credentials'],
  ['clients', lazy(() => import('./pages/clients/ListPage')), 'Client Portal Credentials'],
  ['clients/new', lazy(() => import('./pages/clients/FormPage')), 'New Client Page - Single Client Form'],
  ['clients/center/:id?', lazy(() => import('./pages/clients/DetailPage')), 'Client Portal Credentials'],
  ['documents', lazy(() => import('./pages/clients/DocumentsPage')), 'Document'],
  ['tags', lazy(() => import('./pages/clients/TagsPage'))],
  ['accounts', lazy(() => import('./pages/trading/ListPage')), 'Client Portal Credentials'],
  ['transactions/new', lazy(() => import('./pages/funding/FormPage')), 'New Transaction Button'],
  ['tasks', lazy(() => import('./pages/tasks/ListPage'))],
  ['tasks/new', lazy(() => import('./pages/tasks/FormPage'))],
  ['tasks/center/:id?', lazy(() => import('./pages/tasks/DetailPage'))],
  ['sales-links', lazy(() => import('./pages/ibs/SalesLinksPage'))],
  ['ibs', lazy(() => import('./pages/ibs/ListPage')), 'IB Details Card'],
  ['ibs/links', lazy(() => import('./pages/ibs/LinksPage')), 'IB Details Card'],
  ['ibs/campaigns', lazy(() => import('./pages/ibs/CampaignsPage')), 'Campaigns'],
  ['ibs/rebates', lazy(() => import('./pages/ibs/RebatesPage')), 'Rebates Report'],
  ['pamm', lazy(() => import('./pages/pamm/ListPage')), 'PAMM List'],
  ['pamm/dashboard', lazy(() => import('./pages/pamm/DashboardPage')), 'PAMM Dashboard'],
  ['employees', lazy(() => import('./pages/accounts/ListPage')), 'Employee List'],
  ['employees/:id', lazy(() => import('./pages/accounts/DetailPage')), 'Employee List'],
  ['login-report', lazy(() => import('./pages/accounts/LoginReportPage')), 'Login Reporting'],
  ['departments', lazy(() => import('./pages/accounts/DepartmentsPage')), 'Departments'],
  ['request-group', lazy(() => import('./pages/trading/GroupRequestPage')), 'Request Group'],
  ['platforms', lazy(() => import('./pages/trading/PlatformsPage')), 'Platforms Page'],
  ['risk', lazy(() => import('./pages/trading/RiskPage')), 'Risk Reports'],
  ['invoices', lazy(() => import('./pages/funding/InvoicesPage')), 'Invoices Page Wl'],
  ['clearing-account', () => <CompanyAccounts key="clearing" role="clearing" />, 'Clearing Account'],
  ['company-wallet', () => <CompanyAccounts key="company" role="company" />, 'Company Wallet'],
  ['revenue', lazy(() => import('./pages/trading/RevenuePage')), 'Revenue Wallet'],
  ['config', lazy(() => import('./pages/company/ConfigPage')), 'Config'],
  ['branding', lazy(() => import('./pages/company/BrandingPage')), 'Config'],
  ['reports', lazy(() => import('./pages/reports/ListPage')), 'Custom Reporting'],
  ['reports/:id', lazy(() => import('./pages/reports/DetailPage')), 'Custom Reporting'],
]

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          {PAGES.map(([path, Page, feature]) => (
            <Route key={path} element={<ProtectedRoute feature={feature} />}>
              <Route path={`/${path}`} element={<Suspense fallback={<Spinner />}><Page /></Suspense>} />
            </Route>
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
