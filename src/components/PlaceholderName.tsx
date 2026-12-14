import { useState } from 'react'

/** A name box for a placeholder, such as a pug's name. Saves on Enter or when left. Empty clears it. */
export function PlaceholderName({ saved, onSave }: { saved: string; onSave: (name: string | null) => void }) {
  const [name, setName] = useState(saved)
  const save = () => {
    const next = name.trim()
    if (next !== saved) onSave(next || null)
  }
  return (
    <form
      className="held-name"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <label className="visually-hidden" htmlFor="held-name">
        Name
      </label>
      <input
        id="held-name"
        value={name}
        maxLength={24}
        placeholder="Name"
        autoComplete="off"
        onChange={(e) => setName(e.target.value)}
        onBlur={save}
      />
    </form>
  )
}
