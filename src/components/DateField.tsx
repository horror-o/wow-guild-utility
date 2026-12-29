import { useRef } from 'react'
import { CALENDAR_ICON } from '../lib/icons'
import { parseDayKey, shortDay } from '../lib/time'
import { Icon } from './Icons'

/**
 * A date to pick from the browser's calendar. A plain date box puts the day and
 * month in the order of the browser's language, so the date is written out here.
 */
export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const day = parseDayKey(value)
  const text = day ? `${shortDay(day)} ${day.y}` : 'Pick a date'

  return (
    <div className="date-field">
      <span aria-hidden="true">{label}</span>
      <div className="date-pick">
        <button type="button" aria-label={`${label}: ${text}`} onClick={() => input.current?.showPicker()}>
          {text}
          <Icon path={CALENDAR_ICON} size={18} />
        </button>
        <input ref={input} type="date" value={value} onChange={(e) => onChange(e.target.value)} tabIndex={-1} aria-hidden="true" />
      </div>
    </div>
  )
}
