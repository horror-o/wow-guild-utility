import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { canViewRoster, ROLE_LABELS } from '../lib/permissions'

export function Layout() {
  const { session, player, signIn, signOut, loading } = useAuth()

  return (
    <div className="app">
      <header className="site-header">
        <NavLink to="/" className="brand">
          &lt;Tree Fiddy&gt; <span>Raids</span>
        </NavLink>
        <nav className="site-nav" aria-label="Main">
          <NavLink to="/" end>
            Raids
          </NavLink>
          {session && <NavLink to="/me">My characters</NavLink>}
          {canViewRoster(player?.role) && <NavLink to="/roster">Roster</NavLink>}
        </nav>
        <div className="account">
          {loading ? null : session ? (
            <>
              <span className="who">
                {player?.display_name}
                {player && player.role !== 'member' && <span className="badge">{ROLE_LABELS[player.role]}</span>}
              </span>
              <button type="button" className="button quiet" onClick={() => void signOut()}>
                Sign out
              </button>
            </>
          ) : (
            <button type="button" className="button" onClick={() => void signIn()}>
              Sign in with Discord
            </button>
          )}
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  )
}
