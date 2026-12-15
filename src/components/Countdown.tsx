import { countdown } from '../lib/time'
import { count, listed } from '../lib/words'

/** Days, hours and minutes until the raid starts, then whether it is under way or done. */
export function Countdown({ startsAt, now }: { startsAt: Date; now: Date }) {
  const c = countdown(startsAt, now)
  if (c.state !== 'upcoming') {
    return (
      <div className="countdown">
        <span className="countdown-state">{c.state === 'live' ? 'Under way' : 'Done'}</span>
      </div>
    )
  }
  const parts: [number, string, string][] = [
    [c.days, c.days === 1 ? 'DAY' : 'DAYS', 'day'],
    [c.hours, c.hours === 1 ? 'HR' : 'HRS', 'hour'],
    [c.minutes, 'MIN', 'minute'],
  ]
  const spoken = listed(parts.filter(([value]) => value > 0).map(([value, , name]) => count(value, name)))
  return (
    <div className="countdown" role="timer" aria-label={`Starts in ${spoken}`}>
      {parts.map(([value, unit, name]) => (
        <span key={name} className="countdown-part" aria-hidden="true">
          <span className="countdown-value">{String(value).padStart(2, '0')}</span>
          <span className="countdown-unit">{unit}</span>
        </span>
      ))}
    </div>
  )
}
