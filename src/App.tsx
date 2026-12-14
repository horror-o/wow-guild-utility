import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { Layout } from './components/Layout'
import { isConfigured } from './lib/supabase'
import { AvailabilityPage } from './pages/AvailabilityPage'
import { BestTimesPage } from './pages/BestTimesPage'
import { MyCharactersPage } from './pages/MyCharactersPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PingsPage } from './pages/PingsPage'
import { PlansPage } from './pages/PlansPage'
import { RaidsPage } from './pages/RaidsPage'
import { RosterPage } from './pages/RosterPage'

export default function App() {
  if (!isConfigured) return <NotConfigured />
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<RaidsPage />} />
            <Route path="me" element={<MyCharactersPage />} />
            <Route path="availability" element={<AvailabilityPage />} />
            <Route path="roster" element={<RosterPage />} />
            <Route path="best-times" element={<BestTimesPage />} />
            <Route path="plans" element={<PlansPage />} />
            <Route path="pings" element={<PingsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

function NotConfigured() {
  return (
    <main className="content stack" style={{ maxWidth: 640 }}>
      <h1>Almost there</h1>
      <p>
        The site can't reach its database yet. Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_KEY</code>{' '}
        in <code>.env.local</code> (or in the Vercel project settings) and reload. The README has the steps.
      </p>
    </main>
  )
}
