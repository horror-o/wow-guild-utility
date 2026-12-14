import { Link } from 'react-router-dom'
import { BossIcon } from '../components/Icons'
import { usePageTitle } from '../lib/hooks'

export function NotFoundPage() {
  usePageTitle('Not found')
  return (
    <section className="lost">
      <div className="lost-water" aria-hidden="true">
        <span className="ripple" />
        <span className="ripple late" />
        <div className="boss-seal">
          <BossIcon size={60} />
        </div>
      </div>
      <h1>Not on the map</h1>
      <Link to="/" className="button">
        Back to raids
      </Link>
    </section>
  )
}
