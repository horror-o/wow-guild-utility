import type { ReactNode } from 'react'

export interface SegmentedProps<T> {
  label: string
  options: { value: T; label: ReactNode; disabled?: boolean }[]
  /** The pressed option, if any. */
  value: T | null
  onChange: (value: T) => void
  busy?: boolean
  className?: string
}

/** A row of buttons with one pressed, such as Coming, Maybe and Can't make it. */
export function Segmented<T extends string | number | null>({
  label,
  options,
  value,
  onChange,
  busy,
  className,
}: SegmentedProps<T>) {
  return (
    <div className={className ? `segmented ${className}` : 'segmented'} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          data-value={o.value ?? undefined}
          aria-pressed={o.value === value}
          disabled={busy || o.disabled}
          onClick={() => o.value !== value && onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
