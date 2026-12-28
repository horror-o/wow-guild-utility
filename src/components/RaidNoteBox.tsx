import { useState } from 'react'

/** Leaders' notes on a raid, saved when the box loses focus. */
export function RaidNoteBox({ note, onSave }: { note: string; onSave: (note: string) => void }) {
  const [value, setValue] = useState(note)
  return (
    <label>
      Leader notes
      <textarea
        rows={2}
        maxLength={200}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => value.trim() !== note && onSave(value.trim())}
      />
    </label>
  )
}
