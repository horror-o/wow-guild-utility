import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// A new release replaces the code files, so a tab opened before it can't load a page it hasn't
// shown yet. Reload to pick up the new release, but not twice in ten seconds, so a file that
// really is missing can't keep reloading the page.
window.addEventListener('vite:preloadError', () => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('tf-reloaded')) < 10_000) return
    sessionStorage.setItem('tf-reloaded', String(Date.now()))
  } catch {
    // Storage that refuses can't tell a second try from the first, so don't risk it.
    return
  }
  window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
