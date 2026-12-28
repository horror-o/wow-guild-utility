import { lazy, Suspense, type ComponentType } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { Layout } from './components/Layout'
import { PageLoading } from './components/Loading'
import { isConfigured } from './lib/supabase'
import { NotFoundPage } from './pages/NotFoundPage'
import { RaidsPage } from './pages/RaidsPage'

/** A page whose code loads the first time it's opened, showing its title and the loading line until then. */
function later(title: string, load: () => Promise<ComponentType>) {
  const Page = lazy(async () => ({ default: await load() }))
  return (
    <Suspense fallback={<PageLoading title={title} />}>
      <Page />
    </Suspense>
  )
}

const myCharacters = later('My characters', () => import('./pages/MyCharactersPage').then((m) => m.MyCharactersPage))
const availability = later('Availability', () => import('./pages/AvailabilityPage').then((m) => m.AvailabilityPage))
const roster = later('Roster', () => import('./pages/RosterPage').then((m) => m.RosterPage))
const bestTimes = later('Best times', () => import('./pages/BestTimesPage').then((m) => m.BestTimesPage))
const plans = later('Raid plans', () => import('./pages/PlansPage').then((m) => m.PlansPage))
const pings = later('Pings', () => import('./pages/PingsPage').then((m) => m.PingsPage))
const yourPings = later('Your pings', () => import('./pages/YourPingsPage').then((m) => m.YourPingsPage))

export default function App() {
  if (!isConfigured) return <NotConfigured />
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<RaidsPage />} />
            <Route path="me" element={myCharacters} />
            <Route path="availability" element={availability} />
            <Route path="roster" element={roster} />
            <Route path="best-times" element={bestTimes} />
            <Route path="plans" element={plans} />
            <Route path="pings" element={pings} />
            <Route path="your-pings" element={yourPings} />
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
