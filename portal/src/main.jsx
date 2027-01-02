import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { ToastProvider } from './components/ui'
import { SessionProvider } from './utils/Session'
import '@mdi/font/css/materialdesignicons.min.css'
import './index.css'

createRoot(document.getElementById('root')).render(
  <StrictMode><BrowserRouter><SessionProvider><ToastProvider><App /></ToastProvider></SessionProvider></BrowserRouter></StrictMode>,
)
