import { useState } from 'react'
import { Icon, QUILL } from './Icons'
import { NoteEditor } from './NoteEditor'

/** A leader's notes on a raid or a player in it. One line until pressed, then a box to type in. */
export function NoteBox({
  label,
  prefix = '',
  note,
  maxLength,
  onSave,
}: {
  label: string
  /** Says who can read the note, in front of its text. */
  prefix?: string
  note: string
  maxLength: number
  onSave: (note: string) => void
}) {
  const [open, setOpen] = useState(false)
  if (open) {
    return (
      <NoteEditor
        label={label}
        initial={note}
        maxLength={maxLength}
        onSave={(text) => (text.trim() === note ? setOpen(false) : onSave(text.trim()))}
        onClose={() => setOpen(false)}
      />
    )
  }
  return (
    <button
      type="button"
      className={`note-line${prefix ? ' leaders' : ''}${note ? '' : ' empty'}`}
      title={note}
      onClick={() => setOpen(true)}
    >
      <span>
        <Icon path={QUILL} size={14} />
        {note ? (
          <>
            <span className="visually-hidden">Edit {label.toLowerCase()}: </span>
            {prefix}
            {note}
          </>
        ) : (
          label
        )}
      </span>
    </button>
  )
}
