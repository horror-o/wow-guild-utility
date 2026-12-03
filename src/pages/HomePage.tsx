import { useAuth } from '../auth/context'

/** The public page. The raid calendar and teams land here in the next step. */
export function HomePage() {
  const { session, signIn } = useAuth()

  return (
    <section className="stack">
      <h1>Raids</h1>
      <p className="lead">Times are in Adelaide time.</p>
      <div className="card empty">
        <p>No raids scheduled yet.</p>
      </div>
      {!session && (
        <div className="card">
          <h2>Raiding with us regularly?</h2>
          <p>Sign in and add your characters.</p>
          <button type="button" className="button" onClick={() => void signIn()}>
            Sign in with Discord
          </button>
        </div>
      )}
    </section>
  )
}
