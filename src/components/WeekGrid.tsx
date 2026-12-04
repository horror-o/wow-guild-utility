import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from 'react'
import { DAY_LONG, DAY_SHORT, FIRST_SLOT, SLOTS, WEEK_ORDER, slotClock, slotLabel } from '../lib/availability'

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
  gridRef?: Ref<HTMLDivElement>
}

const row = (slot: number) => slot - FIRST_SLOT + 2

/** Thursday to Wednesday across, noon to 2 am down, in half hours. */
export function WeekGrid({ look, onCell, window, today, gridRef, className, ...rest }: Props) {
  return (
    <div ref={gridRef} className={`week-grid ${className ?? ''}`} {...rest}>
      <div className="wg-corner" style={{ gridColumn: 1, gridRow: 1 }}>
        Adelaide
      </div>
      {WEEK_ORDER.map((weekday, i) => (
        <div
          key={weekday}
          className={`wg-day${weekday === today ? ' today' : ''}`}
          style={{ gridColumn: i + 2, gridRow: 1 }}
          title={DAY_LONG[weekday]}
        >
          {DAY_SHORT[weekday]}
        </div>
      ))}
      {SLOTS.filter((s) => s % 2 === 0).map((slot) => (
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
        SLOTS.map((slot) => {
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

