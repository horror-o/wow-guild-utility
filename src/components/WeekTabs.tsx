import { CYCLE_NAME } from '../lib/availability'
import { formatWeek, sameDay, type Day } from '../lib/time'

/** Week A and Week B, for a player whose weeks alternate. */
export function WeekTabs({
  starts,
  thisWeek,
  tab,
  onTab,
  across,
}: {
  starts: Record<1 | 2, Day>
  thisWeek: Day
  tab: 1 | 2
  onTab: (tab: 1 | 2) => void
  across?: boolean
}) {
  return (
    <div className={`cycle-tabs${across ? ' across' : ''}`} role="tablist" aria-label="Weeks">
      {([1, 2] as const).map((c) => (
        <button key={c} type="button" role="tab" aria-selected={tab === c} className="cycle-tab" onClick={() => onTab(c)}>
          <span className="cycle-name">{CYCLE_NAME[c]}</span>
          <span className="cycle-when">{sameDay(starts[c], thisWeek) ? 'This week' : 'Next week'}</span>
          <span className="cycle-dates">{formatWeek(starts[c])}</span>
        </button>
      ))}
    </div>
  )
}
