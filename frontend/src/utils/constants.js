export const CRM_VERSION = '1.0.6'

// icon, label, path or children. `feature` hides the link when the department has no access.
export const MENU = [
  { icon: 'screen', label: 'Dashboard', to: '/', feature: 'Operations Dashboard Page' },
  { icon: 'alarm', label: 'Reminders List', to: '/reminders', feature: 'Client Portal Credentials' },
  { icon: 'screen', label: 'Sales Dashboard', to: '/sales-dashboard', feature: 'Sales Dashboard Page' },
  {
    icon: 'id', label: 'Clients', children: [
      { label: 'Clients Center', to: '/clients/center', feature: 'Client Portal Credentials' },
      { label: 'Clients List', to: '/clients', feature: 'Client Portal Credentials' },
      { label: 'Accounts List', to: '/accounts', feature: 'Client Portal Credentials' },
      { label: 'Documents List', to: '/documents', feature: 'Document' },
      { label: 'New Client', to: '/clients/new', feature: 'New Client Page - Single Client Form' },
      { label: 'New Transaction', to: '/transactions/new', feature: 'New Transaction Button' },
      { label: 'Sales Links', to: '/sales-links' },
      { label: 'Tags List', to: '/tags' },
    ],
  },
  { icon: 'check', label: 'Tasks', children: [{ label: 'Tasks Center', to: '/tasks/center' }, { label: 'Tasks List', to: '/tasks' }] },
  {
    icon: 'tree', label: 'IBs', children: [
      { label: 'IBs List', to: '/ibs', feature: 'IB Details Card' },
      { label: 'IBs Links', to: '/ibs/links', feature: 'IB Details Card' },
      { label: 'Campaigns', to: '/ibs/campaigns', feature: 'Campaigns' },
      { label: 'Rebates Report', to: '/ibs/rebates', feature: 'Rebates Report' },
    ],
  },
  {
    icon: 'tree', label: 'PAMM', children: [
      { label: 'PAMM Traders', to: '/pamm', feature: 'PAMM List' },
      { label: 'PAMM Dashboard', to: '/pamm/dashboard', feature: 'PAMM Dashboard' },
    ],
  },
  {
    icon: 'gear', label: 'Management', children: [
      { label: 'Employees List', to: '/employees', feature: 'Employee List' },
      { label: 'Login Reporting', to: '/login-report', feature: 'Login Reporting' },
      { label: 'Request Group', to: '/request-group', feature: 'Request Group' },
      { label: 'Departments', to: '/departments', feature: 'Departments' },
      { label: 'Platforms', to: '/platforms', feature: 'Platforms Page' },
    ],
  },
  { icon: 'chart', label: 'Risk', children: [{ label: 'Risk Reports', to: '/risk', feature: 'Risk Reports' }] },
  { icon: 'chart', label: 'Accounting', children: [{ label: 'Invoices', to: '/invoices', feature: 'Invoices Page Wl' }] },
  {
    icon: 'home', label: 'Company', children: [
      { label: 'Clearing Account', to: '/clearing-account', feature: 'Clearing Account' },
      { label: 'Company Wallet', to: '/company-wallet', feature: 'Company Wallet' },
      { label: 'Revenue Report', to: '/revenue', feature: 'Revenue Wallet' },
      { label: 'Config', to: '/config', feature: 'Config' },
      { label: 'Branding', to: '/branding', feature: 'Config' },
    ],
  },
  { icon: 'doc', label: 'Reports', children: [{ label: 'Custom Reports', to: '/reports', feature: 'Custom Reporting' }] },
]

export const SEARCH_FIELDS = [
  { id: '', name: 'All' }, { id: 'id', name: 'Crm ID' }, { id: 'name', name: 'Full name' }, { id: 'email', name: 'Email' },
  { id: 'country', name: 'Country' }, { id: 'login', name: 'Login' }, { id: 'phone', name: 'Phone' }, { id: 'tags', name: 'Tags' },
]
export const CONDITIONS = [{ id: '=', name: '=' }, { id: 'contains', name: 'Contains' }, { id: 'starts', name: 'Starts' }, { id: 'ends', name: 'Ends' }]
export const CLOSE_STATUS = { approve: 'Approved - Closed', decline: 'Not Approved - Closed', remove: 'Removed' }
export const YES_NO = [{ id: true, name: 'YES' }, { id: false, name: 'NO' }]
export const asOptions = (values) => values.map((v) => ({ id: v, name: String(v) }))
export const PERIODS = [
  'All Time', 'Current Day', 'Last 7 Days', 'Last 31 Days', 'Last 365 Days', 'Last Week', 'Last Month', 'Last Year', 'This Year', 'This Month', 'This Week',
]
