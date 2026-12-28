import { useState } from 'react'

/** Notes on a raid or a player in it, saved when the box loses focus. */
export function NoteBox({
  label,
  note,
  maxLength,
  onSave,
}: {
  label: string
  note: string
  maxLength: number
  onSave: (note: string) => void
}) {
  const [value, setValue] = useState(note)
  return (
    <label>
      {label}
      <textarea
        rows={2}
        maxLength={maxLength}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => value.trim() !== note && onSave(value.trim())}
      />
    </label>
  )
}
