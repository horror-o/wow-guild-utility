import { useEffect, useState } from 'react'
import { WeekGrid } from './WeekGrid'
import { WeekTabs } from './WeekTabs'
import { markLook, weekSlots } from './weekMarks'
import {
  CYCLE_NAME,
  alternates,
  cycleStarts,
  cycleWeekOf,
  rowsIn,
  weekFromRows,
  type AvailabilityRow,
  type WeekWindow,
} from '../lib/availability'
import { classKey } from '../lib/icons'
import { supabase } from '../lib/supabase'
import { TIME_ZONE, localToday, sameDay, weekStart, weekdayOf } from '../lib/time'
import type { Character } from '../lib/types'
import { count } from '../lib/words'

export interface WeekOwner {
  /** The player, as availability belongs to them and not to a character. */
  id: string
  character?: Pick<Character, 'class'>
  name: string
}

interface Props {
  who: WeekOwner
  now: Date
  /** A raid time to outline on their week. */
  window?: WeekWindow | null
}

/** One player's availability, to look at. */
export function PlayerWeek({ who, now, window }: Props) {
  const [rows, setRows] = useState<AvailabilityRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const thisWeek = weekStart(localToday(now))
  const [tab, setTab] = useState<1 | 2>(() => cycleWeekOf(window?.week ?? thisWeek))

  useEffect(() => {
    let stale = false
    void supabase
      .from('availability')
      .select('player_id, cycle_week, weekday, slot, level, time_zone, updated_at')
      .eq('player_id', who.id)
      .then(({ data, error: failed }) => {
        if (stale) return
        setRows((data ?? []) as AvailabilityRow[])
        setError(failed?.message ?? null)
      })
    return () => {
      stale = true
    }
  }, [who.id])

  const split = alternates(rows ?? [])
  const starts = cycleStarts(thisWeek)
  const start = split ? starts[tab] : (window?.week ?? thisWeek)
  const shown = weekFromRows(rowsIn((rows ?? []).filter((r) => !split || r.cycle_week === tab), TIME_ZONE, start))
  const slots = weekSlots(shown, now)
  const free = [...shown.values()].filter((l) => l === 'free').length / 2
  const maybe = shown.size / 2 - free
  const inWindowWeek = !window?.week || sameDay(start, window.week)

  return (
    <section className="ping-player">
      <header>
        <h2 className="class-colour" data-class={who.character ? classKey(who.character.class) : undefined}>
          {who.name}
        </h2>
        <p className="meta">
          {rows === null ? (
            'Loading'
          ) : error ? (
            "Couldn't load their week"
          ) : shown.size === 0 ? (
            'Nothing marked'
          ) : (
            <>
              <span className="free-key" aria-hidden="true" /> {count(free, 'hour')} free
              <span className="maybe-key" aria-hidden="true" /> {count(maybe, 'hour')} if needed
            </>
          )}
        </p>
      </header>
      {split && <WeekTabs starts={starts} thisWeek={thisWeek} tab={tab} onTab={setTab} across />}
      <WeekGrid
        className={`viewing${rows === null ? ' waiting' : ''}`}
        look={markLook(shown, slots)}
        slots={slots}
        today={sameDay(start, thisWeek) ? weekdayOf(localToday(now)) : undefined}
        start={split || window?.week ? start : undefined}
        window={window && inWindowWeek ? clip(window, slots) : null}
        aria-label={split ? `${who.name}'s ${CYCLE_NAME[tab]}` : `${who.name}'s usual raid week`}
      />
    </section>
  )
}

/** The part of a window that falls on the grid. */
function clip(window: WeekWindow, slots: number[]): WeekWindow | null {
  const slot = Math.max(window.slot, slots[0])
  const end = Math.min(window.slot + window.length, slots[slots.length - 1] + 1)
  return end > slot ? { ...window, slot, length: end - slot } : null
}
