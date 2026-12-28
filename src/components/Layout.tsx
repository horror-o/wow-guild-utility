import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { canPlanRaids, canViewRoster, isOfficer, ROLE_LABELS } from '../lib/permissions'
import { useNewPingCount } from '../lib/pings'
import { useUnseenPings } from '../lib/playerPings'
import { useTheme } from '../lib/theme'
import { BELL, Icon, MOON, SUN, Tabard } from './Icons'

export function Layout() {
  const { session, player, signIn, signOut, loading } = useAuth()
  const [theme, toggleTheme] = useTheme()
  const location = useLocation()
  const newPings = useNewPingCount(player?.id, isOfficer(player?.role), location.pathname)
  const yourPings = useUnseenPings(player?.id, location.pathname)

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
            {player && <NavLink to="/availability">Availability</NavLink>}
            {canViewRoster(player?.role) && (
              <div className="war-room" role="group" aria-labelledby="war-room-name">
                <span className="war-room-name" id="war-room-name">
                  War Room
                </span>
                <NavLink to="/roster">Roster</NavLink>
                <NavLink to="/best-times">Best times</NavLink>
                {canPlanRaids(player?.role) && <NavLink to="/plans">Plans</NavLink>}
                {isOfficer(player?.role) && (
                  <NavLink to="/pings">
                    Pings
                    {newPings > 0 && (
                      <span className="nav-count">
                        {newPings}
                        <span className="visually-hidden"> new</span>
                      </span>
                    )}
                  </NavLink>
                )}
              </div>
            )}
          </nav>
          <div className="account">
            {loading ? null : session ? (
              <>
                {player && (
                  <NavLink
                    to="/your-pings"
                    className="icon-button bell"
                    aria-label={yourPings > 0 ? `Your pings, ${yourPings} new` : 'Your pings'}
                    title="Your pings"
                  >
                    <Icon path={BELL} size={16} />
                    {yourPings > 0 && <span className="nav-count">{yourPings}</span>}
                  </NavLink>
                )}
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
                <span className="sign-in-long">Sign in with Discord</span>
                <span className="sign-in-short">Sign in</span>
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
