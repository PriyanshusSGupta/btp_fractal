import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './leafletIconFix'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
