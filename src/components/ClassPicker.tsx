import { classKey } from '../lib/icons'
import { Token } from './Token'

/** A row of class medallions. Picking one adds a placeholder of that class. */
export function ClassPicker({
  classes,
  busy,
  label,
  onPick,
}: {
  classes: string[]
  busy: boolean
  label: (className: string) => string
  onPick: (className: string) => void
}) {
  return (
    <ul className="plain class-picker">
      {classes.map((name) => (
        <li key={name} data-class={classKey(name)}>
          <button type="button" disabled={busy} aria-label={label(name)} title={name} onClick={() => onPick(name)}>
            <Token className={name} size="small" ghost />
            <span>{name}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
