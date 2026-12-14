import { useCallback, useState, type ReactNode } from 'react'
import { ConfirmDialog, type Ask } from '../components/ConfirmDialog'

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
