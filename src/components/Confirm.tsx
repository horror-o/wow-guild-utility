import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

interface Ask {
  message: string
  confirm: string
  keep: string
  resolve: (yes: boolean) => void
}

/**
 * A themed stand-in for window.confirm. Render the element it returns once,
 * then `await confirm(...)` wherever the browser's popup was.
 */
export function useConfirm(): [
  ReactNode,
  (message: string, labels: { confirm: string; keep?: string }) => Promise<boolean>,
] {
  const [ask, setAsk] = useState<Ask | null>(null)
  const confirm = useCallback(
    (message: string, labels: { confirm: string; keep?: string }) =>
      new Promise<boolean>((resolve) => setAsk({ message, confirm: labels.confirm, keep: labels.keep ?? 'Keep', resolve })),
    [],
  )
  const element = ask ? (
    <ConfirmDialog
      ask={ask}
      onDone={(yes) => {
        ask.resolve(yes)
        setAsk(null)
      }}
    />
  ) : null
  return [element, confirm]
}

function ConfirmDialog({ ask, onDone }: { ask: Ask; onDone: (yes: boolean) => void }) {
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
