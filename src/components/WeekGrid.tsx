import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from 'react'
import { DAY_LONG, DAY_SHORT, SLOTS, WEEK_ORDER, slotClock, slotLabel } from '../lib/availability'
import { addDays, localTimeToDate, monthName, zoneName, zoneTitle, type Day } from '../lib/time'

export interface CellLook {
  className?: string
  style?: CSSProperties
  content?: ReactNode
  /** Read out with the day and time, like "free". */
  state?: string
  pressed?: boolean
}

interface Props extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  look: (weekday: number, slot: number) => CellLook
  onCell?: (weekday: number, slot: number, keyboard: boolean) => void
  /** A raid window drawn over the grid. */
  window?: { weekday: number; slot: number; length: number } | null
  today?: number
  /** The Wednesday this grid is for, to put dates on the days. Leave out for a usual week. */
  start?: Day
  /** The half hours down the side, 9 am to 2 am unless told otherwise. */
  slots?: number[]
  gridRef?: Ref<HTMLDivElement>
}

/** Wednesday to Tuesday across, half hours down, in the viewer's time. */
export function WeekGrid({ look, onCell, window, today, start, slots = SLOTS, gridRef, className, style, ...rest }: Props) {
  const row = (slot: number) => slot - slots[0] + 2
  return (
    <div
      ref={gridRef}
      className={`week-grid ${className ?? ''}`}
      style={{ gridTemplateRows: `auto repeat(${slots.length}, var(--row))`, ...style }}
      {...rest}
    >
      <div className="wg-corner" style={{ gridColumn: 1, gridRow: 1 }}>
        {zoneName()}
      </div>
      {WEEK_ORDER.map((weekday, i) => {
        const date = start ? addDays(start, i) : null
        return (
          <div
            key={weekday}
            className={`wg-day${weekday === today ? ' today' : ''}`}
            style={{ gridColumn: i + 2, gridRow: 1 }}
            title={date ? `${DAY_LONG[weekday]} ${date.d} ${monthName(date.m)}` : DAY_LONG[weekday]}
          >
            {DAY_SHORT[weekday]}
            {date && <span className="wg-date">{date.d}</span>}
          </div>
        )
      })}
      {slots.filter((s) => s % 2 === 0).map((slot) => (
        <div
          key={slot}
          className={`wg-hour${slot === 48 ? ' midnight' : ''}`}
          style={{ gridColumn: 1, gridRow: `${row(slot)} / span 2` }}
          aria-hidden="true"
        >
          {slot === 48 ? 'midnight' : slotLabel(slot)}
        </div>
      ))}
      {WEEK_ORDER.map((weekday, i) =>
        slots.map((slot) => {
          const cell = look(weekday, slot)
          const edges = ['wg-cell', slot % 2 === 0 ? 'on-hour' : '', slot === 48 ? 'midnight' : '', cell.className ?? '']
          return (
            <button
              key={`${weekday}:${slot}`}
              type="button"
              className={edges.filter(Boolean).join(' ')}
              style={{ gridColumn: i + 2, gridRow: row(slot), ...cell.style }}
              data-weekday={weekday}
              data-slot={slot}
              aria-pressed={cell.pressed}
              aria-label={`${DAY_LONG[weekday]} ${slotClock(slot)}${cell.state ? `, ${cell.state}` : ''}`}
              onClick={(e) => onCell?.(weekday, slot, e.detail === 0)}
            >
              {cell.content}
            </button>
          )
        }),
      )}
      {window && (
        <div
          className="wg-window"
          style={{
            gridColumn: WEEK_ORDER.indexOf(window.weekday) + 2,
            gridRow: `${row(window.slot)} / span ${window.length}`,
          }}
          aria-hidden="true"
        />
      )}
    </div>
  )
}


/**
 * The line over a week grid saying whose clock it runs on. `week` is the
 * Wednesday shown, for daylight saving; `children` follows the zone.
 */
export function ZoneNote({ lead, week, children }: { lead: string; week: Day; children?: ReactNode }) {
  const when = localTimeToDate(addDays(week, 3), 12, 0)
  return (
    <p className="zone-note">
      <svg className="zone-clock" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
        <circle cx="8" cy="8" r="6.4" />
        <path d="M8 4.4V8l2.4 1.6" />
      </svg>
      <span>
        {lead} <span className="zone-name">{zoneTitle(when)}</span>.{children ? <> {children}</> : null}
      </span>
    </p>
  )
}
