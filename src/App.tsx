import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { Layout } from './components/Layout'
import { isConfigured } from './lib/supabase'
import { HomePage } from './pages/HomePage'
import { MyCharactersPage } from './pages/MyCharactersPage'
import { RosterPage } from './pages/RosterPage'

export default function App() {
  if (!isConfigured) return <NotConfigured />
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="me" element={<MyCharactersPage />} />
            <Route path="roster" element={<RosterPage />} />
            <Route path="*" element={<HomePage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

function NotConfigured() {
  return (
    <main className="content stack">
      <h1>Almost there</h1>
      <p>
        The site can't reach its database yet. Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_KEY</code>{' '}
        in <code>.env.local</code> (or in the Vercel project settings) and reload. The README has the steps.
      </p>
    </main>
  )
}
