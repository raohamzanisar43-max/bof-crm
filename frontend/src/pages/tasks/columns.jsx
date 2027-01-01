import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { money, statusClass } from '../../utils/formatters'

export const ID = ['id', 'Task ID', null, { sort: 'id' }]
export const CREATED = ['created_at', 'Created Date', null, { sort: 'created_at' }]
export const CLIENT = ['client_name', 'Client Name', null, { sort: 'client' }]
export const CLIENT_ID = ['client', 'Client ID', null, { sort: 'client' }]
export const COMPANY = ['company', 'Company']
export const STATUS = ['status', 'Status', (v) => <span className={statusClass(v)}>{v}</span>, { sort: 'status' }]
export const AMOUNT = ['amount', 'Amount', (v) => money(v), { sort: 'transaction__amount_requested' }]
export const CURRENCY = ['currency', 'Currency']
export const TITLE = ['title', 'Title']
export const MANAGER = ['sales_manager', 'Sales Manager']
export const DETAIL = ['payment_detail', 'Payment Detail']
const SUBMITTED = ['created_at', 'Submitted', null, { sort: 'created_at' }]
const MONEY = [ID, CLIENT, ['method', 'Method'], ['account', 'Account', (_, r) => r.to_account || r.from_account], AMOUNT, CURRENCY, SUBMITTED]

/** The ten tables of the operations dashboard, in the original order. */
export const DASHBOARD_TABLES = [
  { id: 'dash-payment-methods', title: 'Pending New Payment Methods', params: { topic: 'Payment' }, columns: [ID, CREATED, CLIENT, COMPANY, ['iban', 'Iban'], ['holder_name', 'Bank Holder Name'], ['bank_name', 'Recipient Bank Name'], ['bank_address', 'Recipient Bank Address'], ['swift', 'Recipient Bank Swift'], ['account_number', 'Recipient Bank Account Number'], ['method_title', 'Document Title'], ['wallet_address', 'Wallet Address'], ['wallet_holder', 'Wallet Holder Name'], ['network_name', 'Network Name']] },
  { id: 'dash-card-deposits', title: 'Pending Deposits Requests (Credit Card)', params: { topic: 'Deposit', card: 1 }, columns: MONEY },
  { id: 'dash-withdrawals', title: 'Pending Withdrawals Requests', params: { topic: 'Withdrawal' }, columns: MONEY.map((c) => (c[0] === 'account' ? ['from_account', 'Account'] : c)) },
  { id: 'dash-deposits', title: 'Pending Deposits Requests', params: { topic: 'Deposit', card: 0 }, columns: MONEY.map((c) => (c[0] === 'account' ? ['to_account', 'Account'] : c)) },
  { id: 'dash-transfers', title: 'Pending Transfers Requests', params: { topic: 'Transfer' }, columns: [ID, CLIENT, ['from_account', 'From Account'], ['to_account', 'To Account'], AMOUNT, CURRENCY, SUBMITTED] },
  { id: 'dash-leverage', title: 'Pending Change Leverage', params: { topic: 'Leverage' }, columns: [ID, CREATED, CLIENT, ['new_value', 'New'], COMPANY] },
  { id: 'dash-applications', title: 'Pending Online Applications', params: { topic: 'Application' }, columns: [ID, CREATED, CLIENT, COMPANY] },
  { id: 'dash-accounts', title: 'New Trading Accounts', params: { topic: 'New Account' }, columns: [ID, CREATED, CLIENT, COMPANY] },
  { id: 'dash-documents', title: 'Pending Documents', params: { topic: 'Documents' }, columns: [ID, CREATED, CLIENT, ['doc_type', 'Doc Type'], COMPANY, ['expiry_date', 'Expiry Date'], ['country_of_issue', 'Country of Issue'], ['doc_country', 'Country'], ['doc_city', 'City'], ['document_number', 'Document Number'], ['doc_address', 'Address'], ['last_4_digits', 'Last 4 Digits'], ['document_title', 'Document Title']] },
]

/** TASK / CLIENT / bin buttons at the start of each row */
export const taskActions = (onRemove) => function Actions(row) {
  return (
    <>
      <Link className="btn" to={`/tasks/center/${row.id}`}>TASK</Link>
      <Link className="btn" to={`/clients/center/${row.client}`}>CLIENT</Link>
      {row.is_open && onRemove && <Button kind="light" icon="trash" title={`Delete task ${row.id}`} className="bad" onClick={() => onRemove(row)} />}
    </>
  )
}
