import type { ReactNode } from 'react'
import { raidName, teamName } from '../lib/raids'
import { addDays, dayKey, formatShortTime, formatWeek, localParts, sameDay, weekStart, weekdayName, type Day } from '../lib/time'
import type { Raid } from '../lib/types'
import { ARROW_LEFT, ARROW_RIGHT, Icon } from './Icons'

/** The raid week under the table: a diamond for each day, the raids on it, and the way to other weeks. */
export function WeekRoute({
  week,
  today,
  raids,
  current,
  notes,
  onWeek,
  onRaid,
  children,
}: {
  week: Day
  today: Day
  raids: Raid[]
  current: Raid | undefined
  /** Leaders' notes by raid id, for those who can see them. */
  notes: Record<string, string> | null
  onWeek: (week: Day) => void
  onRaid: (id: string) => void
  /** Officer buttons, after This week. */
  children?: ReactNode
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i))
  return (
    <nav className="route" aria-label="Raid week">
      <div className="route-inner">
        <div className="route-head">
          <button
            type="button"
            className="icon-button bare"
            aria-label="Previous week"
            onClick={() => onWeek(addDays(week, -7))}
          >
            <Icon path={ARROW_LEFT} size={16} />
          </button>
          <h2>{formatWeek(week)}</h2>
          <button
            type="button"
            className="icon-button bare"
            aria-label="Next week"
            onClick={() => onWeek(addDays(week, 7))}
          >
            <Icon path={ARROW_RIGHT} size={16} />
          </button>
        </div>
        <ol className="route-days">
          {days.map((day) => {
            const onDay = raids
              .filter((r) => sameDay(localParts(new Date(r.starts_at)), day))
              .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
            // The day's diamond picks its first raid, then each press moves to the next.
            const at = onDay.findIndex((r) => r.id === current?.id)
            const next = onDay[(at + 1) % onDay.length]
            const classes = [
              'route-day',
              sameDay(day, today) ? 'today' : '',
              onDay.length ? 'has-raid' : '',
              onDay.some((r) => r.id === current?.id) ? 'current' : '',
            ]
            return (
              <li key={dayKey(day)} className={classes.filter(Boolean).join(' ')}>
                <span className="dow">{weekdayName(day).slice(0, 3).toUpperCase()}</span>
                {next ? (
                  <button
                    type="button"
                    className="peg"
                    aria-label={`${weekdayName(day)} ${day.d}, ${raidName(next)}`}
                    onClick={() => next.id !== current?.id && onRaid(next.id)}
                  >
                    <span>{day.d}</span>
                  </button>
                ) : (
                  <span className="peg">
                    <span>{day.d}</span>
                  </span>
                )}
                <span className="week-raids">
                  {onDay.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className="week-raid"
                      aria-current={r.id === current?.id}
                      onClick={() => onRaid(r.id)}
                    >
                      <span className="week-raid-title">
                        {r.instance} ({r.size})
                      </span>
                      {teamName(r) && (
                        <span className="week-raid-team">
                          <span className="week-raid-comma">, </span>
                          {teamName(r)}
                        </span>
                      )}
                      <span className="week-raid-time">
                        <span className="week-raid-comma">, </span>
                        {formatShortTime(new Date(r.starts_at))}
                      </span>
                      {r.notes && (
                        <span className="week-raid-note">
                          <span className="week-raid-comma">, </span>
                          {r.notes}
                        </span>
                      )}
                      {notes?.[r.id] && (
                        <span className="week-raid-note leaders">
                          <span className="week-raid-comma">, </span>
                          Leaders: {notes[r.id]}
                        </span>
                      )}
                    </button>
                  ))}
                </span>
              </li>
            )
          })}
        </ol>
        <div className="route-tools">
          {!sameDay(week, weekStart(today)) && (
            <button type="button" className="link-button" onClick={() => onWeek(weekStart(today))}>
              This week
            </button>
          )}
          {children}
        </div>
      </div>
    </nav>
  )
}
