import { useState } from 'react'
import { FormModal } from '../../components/ui/Modal'
import { get, post } from '../../utils/api'
import { useLookups } from '../../utils/AuthContext'

/** Create New Employee (a dialog, as in the old CRM) */
export default function EmployeeForm({ onDone, onClose }) {
  const { countries, departments, employees, languages } = useLookups()
  const [cities, setCities] = useState([])
  const loadCities = (country) => (country ? get('cities/', { country, limit: 500 }).then((r) => setCities(r.results)) : setCities([]))
  return (
    <FormModal title="Create New Employee" submit="Create Operator" initial={{ role: 'Employee', departments: [], languages: [] }} onClose={onClose} onSubmit={(d) => post('employees/', d).then(onDone)} fields={[
      { name: 'first_name', label: 'First Name', required: true }, { name: 'middle_name', label: 'Middle Name' }, { name: 'last_name', label: 'Last Name', required: true }, { name: 'email', label: 'Email', type: 'email', required: true }, { name: 'phone', label: 'Phone' }, { name: 'second_phone', label: 'Second Phone' },
      { name: 'country', label: 'Country', type: 'select', options: countries, onPick: loadCities, placeholder: 'Select a country' }, { name: 'city', label: 'City', type: 'select', options: cities, placeholder: 'Select city' }, { name: 'languages', label: 'Languages', type: 'multi', options: languages, placeholder: 'Select' },
      { name: 'username', label: 'Username', required: true }, { name: 'password', label: 'Password', type: 'password', required: true }, { name: 'title', label: 'Position' }, { name: 'departments', label: 'Departments', type: 'multi', options: departments, required: true, placeholder: 'Select' }, { name: 'supervisor', label: 'Manager', type: 'select', options: employees, placeholder: 'None' },
      { name: 'role', label: 'Role', type: 'select', options: [{ id: 'Employee', name: 'Employee' }, { id: 'Manager', name: 'Manager' }], required: true },
    ]} />
  )
}
