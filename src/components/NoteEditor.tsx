import { useEffect, useRef, useState } from 'react'

/** An officer's private note on a player. */
export function NoteEditor({
  name,
  initial,
  onSave,
  onClose,
}: {
  name: string
  initial: string
  onSave: (note: string) => Promise<void>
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
        void onSave(note)
      }}
    >
      <label>
        <span className="visually-hidden">Officer note for {name}</span>
        <textarea
          rows={2}
          maxLength={2000}
          value={note}
          placeholder="Officer note"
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
