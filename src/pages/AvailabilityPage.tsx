import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { WeekGrid } from '../components/WeekGrid'
import {
  WEEK_ORDER,
  fromKey,
  gridHours,
  rowsIn,
  slotKey,
  slotRange,
  weekFromRows,
  weekToRows,
  type Level,
  type Week,
} from '../lib/availability'
import { describeSaveError } from '../lib/characters'
import { useNow } from '../lib/hooks'
import { supabase } from '../lib/supabase'
import { TIME_ZONE, localToday, weekStart, weekdayOf } from '../lib/time'

type Brush = Level | 'clear'

const BRUSHES: { value: Brush; label: string }[] = [
  { value: 'free', label: 'Free' },
  { value: 'maybe', label: 'If needed' },
  { value: 'clear', label: 'Clear' },
]

interface Stroke {
  from: { weekday: number; slot: number }
  /** What the stroke paints. Null clears. */
  level: Level | null
  base: Week
}

/** Every cell in the box between two cells, across days in raid week order. */
function box(a: { weekday: number; slot: number }, b: { weekday: number; slot: number }): number[] {
  const [c1, c2] = [WEEK_ORDER.indexOf(a.weekday), WEEK_ORDER.indexOf(b.weekday)].sort((x, y) => x - y)
  const [s1, s2] = [a.slot, b.slot].sort((x, y) => x - y)
  const keys: number[] = []
  for (let c = c1; c <= c2; c++) for (let s = s1; s <= s2; s++) keys.push(slotKey(WEEK_ORDER[c], s))
  return keys
}

function paint(base: Week, keys: number[], level: Level | null): Week {
  const next = new Map(base)
  for (const key of keys) {
    if (level) next.set(key, level)
    else next.delete(key)
  }
  return next
}

function hours(week: Week, level: Level): string {
  const n = [...week.values()].filter((l) => l === level).length / 2
  return `${n} ${n === 1 ? 'hour' : 'hours'}`
}

/** The cell under a pointer, which for touch is not the event target once the finger moves. */
function cellAt(x: number, y: number): { weekday: number; slot: number } | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('.wg-cell')
  if (!el) return null
  return { weekday: Number(el.dataset.weekday), slot: Number(el.dataset.slot) }
}

export function AvailabilityPage() {
  const { session, loading } = useAuth()
  const now = useNow(60_000)
  const me = session?.user.id
  const [week, setWeek] = useState<Week>(new Map())
  const [loaded, setLoaded] = useState(false)
  const [brush, setBrush] = useState<Brush>('free')
  const [status, setStatus] = useState<{ saving: boolean; error: string | null; saved: boolean }>({
    saving: false,
    error: null,
    saved: false,
  })
  const stroke = useRef<Stroke | null>(null)
  const latest = useRef(week)
  const queue = useRef<Promise<void>>(Promise.resolve())

  useEffect(() => {
    if (!me) return
    void supabase
      .from('availability')
      .select('player_id, weekday, slot, level, time_zone')
      .eq('player_id', me)
      .then(({ data, error }) => {
        // Saved in the zone they were entered in, shown in this device's.
        const rows = (data ?? []) as { player_id: string; weekday: number; slot: number; level: Level; time_zone: string }[]
        const loadedWeek = weekFromRows(rowsIn(rows, TIME_ZONE, weekStart(localToday())))
        latest.current = loadedWeek
        setWeek(loadedWeek)
        setLoaded(true)
        if (error) setStatus({ saving: false, saved: false, error: error.message })
      })
  }, [me])

  const save = useCallback(() => {
    setStatus({ saving: true, error: null, saved: false })
    queue.current = queue.current.then(async () => {
      const { error } = await supabase.rpc('set_availability', { slots: weekToRows(latest.current), zone: TIME_ZONE })
      setStatus({ saving: false, error: error ? describeSaveError(error) : null, saved: !error })
    })
  }, [])

  const update = useCallback((next: Week) => {
    latest.current = next
    setWeek(next)
  }, [])

  const endStroke = useCallback(() => {
    if (!stroke.current) return
    const changed = stroke.current.base !== latest.current
    stroke.current = null
    if (changed) save()
  }, [save])

  useEffect(() => {
    window.addEventListener('pointerup', endStroke)
    window.addEventListener('pointercancel', endStroke)
    return () => {
      window.removeEventListener('pointerup', endStroke)
      window.removeEventListener('pointercancel', endStroke)
    }
  }, [endStroke])

  if (loading) return null
  if (!session) return <Navigate to="/" replace />

  function levelFor(key: number): Level | null {
    if (brush === 'clear') return null
    // Painting over the same mark rubs it out, so a tap toggles.
    return latest.current.get(key) === brush ? null : brush
  }

  function start(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !loaded) return
    const cell = cellAt(e.clientX, e.clientY)
    if (!cell) return
    e.preventDefault()
    const base = latest.current
    stroke.current = { from: cell, level: levelFor(slotKey(cell.weekday, cell.slot)), base }
    update(paint(base, [slotKey(cell.weekday, cell.slot)], stroke.current.level))
  }

  function move(e: ReactPointerEvent<HTMLDivElement>) {
    const s = stroke.current
    if (!s) return
    const cell = cellAt(e.clientX, e.clientY)
    if (cell) update(paint(s.base, box(s.from, cell), s.level))
  }

  function key(weekday: number, slot: number, keyboard: boolean) {
    if (!keyboard || !loaded) return
    const k = slotKey(weekday, slot)
    update(paint(latest.current, [k], levelFor(k)))
    save()
  }

  function clearAll() {
    if (week.size === 0 || !window.confirm('Clear your whole week?')) return
    update(new Map())
    save()
  }

  // The guild's raid hours in this device's time, stretched to show anything already marked outside them.
  const raidHours = gridHours(TIME_ZONE, weekStart(localToday(now)))
  let first = raidHours.first
  let last = raidHours.last
  for (const k of week.keys()) {
    const { slot } = fromKey(k, raidHours.dayStart)
    first = Math.min(first, slot - (slot % 2))
    last = Math.max(last, slot | 1)
  }
  const slots = slotRange(first, last)

  const look = (weekday: number, slot: number) => {
    const level = week.get(slotKey(weekday, slot))
    if (!level) return { pressed: false }
    const above = slot > slots[0] ? week.get(slotKey(weekday, slot - 1)) : undefined
    const below = slot < last ? week.get(slotKey(weekday, slot + 1)) : undefined
    const edges = [level, above === level ? '' : 'top', below === level ? '' : 'bottom']
    return {
      className: edges.filter(Boolean).join(' '),
      pressed: true,
      state: level === 'free' ? 'free' : 'free if needed',
    }
  }

  return (
    <div className="when">
      <section className="when-head">
        <h1>Availability</h1>
        <p className="when-sum">
          <span className="free-key" aria-hidden="true" /> {hours(week, 'free')} free
          <br />
          <span className="maybe-key" aria-hidden="true" /> {hours(week, 'maybe')} if needed
        </p>
        <div className="when-tools">
          <div className="segmented brushes" role="group" aria-label="Brush">
            {BRUSHES.map((b) => (
              <button
                key={b.value}
                type="button"
                aria-pressed={brush === b.value}
                className={`brush-${b.value}`}
                onClick={() => setBrush(b.value)}
              >
                {b.label}
              </button>
            ))}
          </div>
          <p className="save-state" role="status">
            {status.error ? (
              <span className="error">{status.error}</span>
            ) : status.saving ? (
              'Saving'
            ) : status.saved ? (
              'Saved'
            ) : (
              ''
            )}
          </p>
        </div>
        {week.size > 0 && (
          <div className="when-links">
            <button type="button" className="link-button" onClick={clearAll}>
              Clear my week
            </button>
          </div>
        )}
      </section>

      <WeekGrid
        className={`editing${loaded ? '' : ' waiting'}`}
        look={look}
        onCell={key}
        slots={slots}
        today={weekdayOf(localToday(now))}
        onPointerDown={start}
        onPointerMove={move}
        aria-label="Your usual raid week"
      />
    </div>
  )
}
