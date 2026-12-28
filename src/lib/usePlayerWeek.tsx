import { useState, type ReactNode } from 'react'
import { WeekDialog, type WeekAsk } from '../components/WeekDialog'

/** Shows a player's availability in a dialog. Render the element it returns once, then call `show`. */
export function usePlayerWeek(): [ReactNode, (ask: WeekAsk) => void] {
  const [ask, show] = useState<WeekAsk | null>(null)
  return [ask && <WeekDialog {...ask} onDone={() => show(null)} />, show]
}
