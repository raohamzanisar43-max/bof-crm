import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { readError } from '../../utils/api'

const ToastContext = createContext(null)
/** const { ok, fail, run } = useToast(); run(promise, 'Saved') reports both outcomes and returns the data or undefined. */
export const useToast = () => useContext(ToastContext)

let next = 0

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const push = useCallback((text, bad) => {
    const id = ++next
    setItems((list) => [...list, { id, text, bad }])
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), bad ? 7000 : 3500)
  }, [])
  const value = useMemo(() => {
    const ok = (text) => push(text, false)
    const fail = (error) => push(typeof error === 'string' ? error : readError(error).message, true)
    return {
      ok, fail,
      async run(promise, message) {
        try {
          const data = await promise
          if (message) ok(message)
          return data ?? true
        } catch (error) {
          fail(error)
          return undefined
        }
      },
    }
  }, [push])
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => <div key={t.id} className={`toast ${t.bad ? 'bad' : ''}`}>{t.text}</div>)}
      </div>
    </ToastContext.Provider>
  )
}
