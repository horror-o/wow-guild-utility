import { useEffect, useRef } from 'react'

export interface Ask {
  message: string
  confirm: string
  keep: string
  resolve: (yes: boolean) => void
}

/** The site's own confirm box. Use it through useConfirm. */
export function ConfirmDialog({ ask, onDone }: { ask: Ask; onDone: (yes: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const answer = useRef(false)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  function close(yes: boolean) {
    answer.current = yes
    dialog.current?.close()
  }

  return (
    <dialog ref={dialog} className="confirm" aria-labelledby="confirm-message" onClose={() => onDone(answer.current)}>
      <p id="confirm-message">{ask.message}</p>
      <div className="actions">
        <button type="button" className="button" onClick={() => close(true)}>
          {ask.confirm}
        </button>
        <button type="button" className="button quiet" autoFocus onClick={() => close(false)}>
          {ask.keep}
        </button>
      </div>
    </dialog>
  )
}
