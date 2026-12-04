import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { canPlanRaids, canViewRoster, ROLE_LABELS } from '../lib/permissions'
import { useTheme } from '../lib/theme'
import { Icon, MOON, SUN, Tabard } from './Icons'

export function Layout() {
  const { session, player, signIn, signOut, loading } = useAuth()
  const [theme, toggleTheme] = useTheme()

  return (
    <div className="app">
      <header className="site-header">
        <div className="site-header-inner">
          <NavLink to="/" className="brand" aria-label="Tree Fiddy raids">
            <Tabard />
            <span className="brand-name">TREE FIDDY</span>
          </NavLink>
          <nav className="site-nav" aria-label="Main">
            <NavLink to="/" end>
              Raids
            </NavLink>
            {session && <NavLink to="/me">My characters</NavLink>}
            {session && <NavLink to="/availability">Availability</NavLink>}
            {canViewRoster(player?.role) && <NavLink to="/roster">Roster</NavLink>}
            {canViewRoster(player?.role) && <NavLink to="/best-times">Best times</NavLink>}
            {canPlanRaids(player?.role) && <NavLink to="/plans">Plans</NavLink>}
          </nav>
          <div className="account">
            {loading ? null : session ? (
              <>
                <span className="who">
                  {player?.display_name}
                  {player && player.role !== 'member' && <span className="rank">{ROLE_LABELS[player.role]}</span>}
                </span>
                <button type="button" className="button quiet small" onClick={() => void signOut()}>
                  Sign out
                </button>
              </>
            ) : (
              <button type="button" className="button small" onClick={() => void signIn()}>
                Sign in with Discord
              </button>
            )}
            <button
              type="button"
              className="icon-button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              <Icon path={theme === 'dark' ? MOON : SUN} size={15} />
            </button>
          </div>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  )
}
