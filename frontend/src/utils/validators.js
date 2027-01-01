export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

/** fields: [{ name, label, required, type }] -> { name: message } */
export function validate(fields, values) {
  const errors = {}
  for (const field of fields) {
    const value = values[field.name]
    const empty = value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)
    if (field.required && empty) errors[field.name] = 'This field is required.'
    else if (!empty && field.type === 'email' && !isEmail(value)) errors[field.name] = 'Enter a valid email.'
    else if (!empty && field.type === 'number' && Number.isNaN(Number(value))) errors[field.name] = 'Enter a number.'
    else if (!empty && field.min !== undefined && Number(value) < field.min) errors[field.name] = `Must be ${field.min} or more.`
  }
  return errors
}
