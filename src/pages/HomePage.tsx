import { useAuth } from '../auth/context'

/** The public page. The raid calendar and teams land here in the next step. */
export function HomePage() {
  const { session, signIn } = useAuth()

  return (
    <section className="stack">
      <h1>Raid schedule</h1>
      <p className="lead">
        Raid times, teams and raid leaders for &lt;Tree Fiddy&gt; will show here, in Adelaide time. Anyone can view
        this page without signing in.
      </p>
      <div className="card empty">
        <p>No raids scheduled yet.</p>
      </div>
      {!session && (
        <div className="card">
          <h2>Raiding with us regularly?</h2>
          <p>Sign in with Discord and add up to 4 characters so officers can put you in a team.</p>
          <button type="button" className="button" onClick={() => void signIn()}>
            Sign in with Discord
          </button>
        </div>
      )}
    </section>
  )
}
