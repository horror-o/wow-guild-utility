import { useEffect, useRef } from 'react'
import { CLOSE, Icon } from './Icons'
import { PlayerWeek, type WeekOwner } from './PlayerWeek'
import { ZoneNote } from './WeekGrid'
import type { WeekWindow } from '../lib/availability'
import { useNow } from '../lib/hooks'
import { localToday, weekStart } from '../lib/time'

export interface WeekAsk {
  who: WeekOwner
  window?: WeekWindow | null
}

/** One player's availability over the page. Use it through usePlayerWeek. */
export function WeekDialog({ who, window, onDone }: WeekAsk & { onDone: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const now = useNow(60_000)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="week-dialog"
      aria-label={`${who.name}'s availability`}
      onClose={onDone}
      // The dialog has no padding of its own, so a click on it is a click outside the box.
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
    >
      <div className="week-dialog-body">
        <button type="button" className="icon-button bare" aria-label="Close" autoFocus onClick={() => dialog.current?.close()}>
          <Icon path={CLOSE} size={18} />
        </button>
        <PlayerWeek who={who} window={window} now={now} />
        <ZoneNote lead="Shown in your local time:" week={window?.week ?? weekStart(localToday(now))} />
      </div>
    </dialog>
  )
}
