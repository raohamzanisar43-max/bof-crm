import { Link } from 'react-router-dom'
import DataTable from '../../components/ui/Table'
import { money } from '../../utils/formatters'

export default function ListPage() {
  return <><h2 className="page-title">IBs List</h2><div className="card"><DataTable id="ibs" title="All IBs" url="ibs/" config exportable columns={[['id', 'Client ID', null, { sort: 'id' }], ['name', 'Client Name', null, { sort: 'first_name' }], ['country_name', 'Country'], ['email', 'Email', null, { sort: 'email' }], ['phone', 'Phone', null, { sort: 'phone' }], ['campaign_name', 'IB Campaign'], ['commission', 'Commission', money], ['referrals', 'Referrals', null, { sort: 'referrals_total' }], ['manager_name', 'Manager']]} actions={(c) => <Link className="btn" to={`/clients/center/${c.id}?tab=ib`}>CLIENT</Link>} /></div></>
}
