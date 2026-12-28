import { useEffect, useRef, useState, type ReactNode } from 'react'

/** A box to type a note in. Nothing is saved until Save note is pressed. */
export function NoteEditor({
  label,
  initial,
  maxLength,
  placeholder,
  onSave,
  onClose,
}: {
  label: ReactNode
  initial: string
  maxLength: number
  placeholder?: string
  onSave: (note: string) => void
  onClose: () => void
}) {
  const [note, setNote] = useState(initial)
  const box = useRef<HTMLTextAreaElement>(null)
  const changed = note !== initial
  // Open with the caret after the note, ready to add to it.
  useEffect(() => {
    const el = box.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])
  return (
    <form
      className="note"
      onSubmit={(e) => {
        e.preventDefault()
        onSave(note)
      }}
    >
      <label>
        {label}
        <textarea
          rows={2}
          maxLength={maxLength}
          value={note}
          placeholder={placeholder}
          ref={box}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
          }}
        />
      </label>
      <div className="actions">
        {changed && (
          <button type="submit" className="button small">
            Save note
          </button>
        )}
        <button type="button" className="link-button" onClick={onClose}>
          Close
        </button>
      </div>
    </form>
  )
}
