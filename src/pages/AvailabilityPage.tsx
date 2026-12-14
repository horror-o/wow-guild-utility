import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { useConfirm } from '../components/Confirm'
import { PageLoading } from '../components/Loading'
import { WeekGrid } from '../components/WeekGrid'
import { markLook, weekSlots } from '../components/weekMarks'
import {
  WEEK_ORDER,
  alternates,
  cycleStarts,
  cycleWeekOf,
  rowsIn,
  slotKey,
  weekFromRows,
  weekToRows,
  type AvailabilityRow,
  type Level,
  type Week,
} from '../lib/availability'
import { describeSaveError } from '../lib/characters'
import { useNow, usePageTitle } from '../lib/hooks'
import { canFillAvailability } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import { TIME_ZONE, formatWeek, localToday, sameDay, weekStart, weekdayOf } from '../lib/time'

type Brush = Level | 'clear'

const BRUSHES: { value: Brush; label: string }[] = [
  { value: 'free', label: 'Free' },
  { value: 'maybe', label: 'If needed' },
  { value: 'clear', label: 'Clear' },
]

type Cycle = 1 | 2

/** One usual week, or a Week A and a Week B when `split`. Without `split` only `a` counts. */
interface Schedule {
  split: boolean
  a: Week
  b: Week
}

const CYCLE_NAME: Record<Cycle, string> = { 1: 'Week A', 2: 'Week B' }

function weekOf(schedule: Schedule, cycle: Cycle): Week {
  return schedule.split && cycle === 2 ? schedule.b : schedule.a
}

function withWeek(schedule: Schedule, cycle: Cycle, week: Week): Schedule {
  return schedule.split && cycle === 2 ? { ...schedule, b: week } : { ...schedule, a: week }
}

function sameWeek(x: Week, y: Week): boolean {
  return x.size === y.size && [...x].every(([k, v]) => y.get(k) === v)
}

interface Stroke {
  cycle: Cycle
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
  usePageTitle('Availability')
  const { session, player, loading } = useAuth()
  const now = useNow(60_000)
  const [confirmElement, confirm] = useConfirm()
  const me = session?.user.id
  const [schedule, setSchedule] = useState<Schedule>({ split: false, a: new Map(), b: new Map() })
  const [tab, setTab] = useState<Cycle>(() => cycleWeekOf(localToday()))
  const [choosing, setChoosing] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [brush, setBrush] = useState<Brush>('free')
  const [status, setStatus] = useState<{ saving: boolean; error: string | null; saved: boolean }>({
    saving: false,
    error: null,
    saved: false,
  })
  const stroke = useRef<Stroke | null>(null)
  const latest = useRef(schedule)
  const queue = useRef<Promise<void>>(Promise.resolve())

  useEffect(() => {
    if (!me) return
    void supabase
      .from('availability')
      .select('player_id, cycle_week, weekday, slot, level, time_zone')
      .eq('player_id', me)
      .then(({ data, error }) => {
        // Saved in the zone they were entered in, shown in this device's.
        const rows = (data ?? []) as AvailabilityRow[]
        const thisWeek = weekStart(localToday())
        const starts = cycleStarts(thisWeek)
        const split = alternates(rows)
        const a = split
          ? weekFromRows(rowsIn(rows.filter((r) => r.cycle_week === 1), TIME_ZONE, starts[1]))
          : weekFromRows(rowsIn(rows, TIME_ZONE, thisWeek))
        const b = split ? weekFromRows(rowsIn(rows.filter((r) => r.cycle_week === 2), TIME_ZONE, starts[2])) : new Map(a)
        const loadedSchedule = { split, a, b }
        latest.current = loadedSchedule
        setSchedule(loadedSchedule)
        setTab(cycleWeekOf(thisWeek))
        setLoaded(true)
        if (error) setStatus({ saving: false, saved: false, error: error.message })
      })
  }, [me])

  const save = useCallback(() => {
    setStatus({ saving: true, error: null, saved: false })
    queue.current = queue.current.then(async () => {
      const { split, a, b } = latest.current
      const { error } = await supabase.rpc('set_availability', {
        slots: weekToRows(a),
        zone: TIME_ZONE,
        week_b: split ? weekToRows(b) : null,
      })
      setStatus({ saving: false, error: error ? describeSaveError(error) : null, saved: !error })
    })
  }, [])

  const update = useCallback((next: Schedule) => {
    latest.current = next
    setSchedule(next)
  }, [])

  const endStroke = useCallback(() => {
    if (!stroke.current) return
    const changed = stroke.current.base !== weekOf(latest.current, stroke.current.cycle)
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

  if (loading) return <PageLoading title="Availability" />
  if (!session) return <Navigate to="/" replace />
  if (!canFillAvailability(player?.role)) {
    return (
      <section className="stack">
        <h1>Availability</h1>
        <p className="hint">Only raiders fill in availability.</p>
      </section>
    )
  }

  const cycle: Cycle = schedule.split ? tab : 1
  const week = weekOf(schedule, cycle)
  const thisWeek = weekStart(localToday(now))
  const starts = cycleStarts(thisWeek)
  const isThisWeek = (c: Cycle) => sameDay(starts[c], thisWeek)

  function levelFor(key: number): Level | null {
    if (brush === 'clear') return null
    // Painting over the same mark rubs it out, so a tap toggles.
    return weekOf(latest.current, cycle).get(key) === brush ? null : brush
  }

  function paintWeek(c: Cycle, base: Week, keys: number[], level: Level | null) {
    update(withWeek(latest.current, c, paint(base, keys, level)))
  }

  function start(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !loaded) return
    const cell = cellAt(e.clientX, e.clientY)
    if (!cell) return
    e.preventDefault()
    const base = weekOf(latest.current, cycle)
    stroke.current = { cycle, from: cell, level: levelFor(slotKey(cell.weekday, cell.slot)), base }
    paintWeek(cycle, base, [slotKey(cell.weekday, cell.slot)], stroke.current.level)
  }

  function move(e: ReactPointerEvent<HTMLDivElement>) {
    const s = stroke.current
    if (!s) return
    const cell = cellAt(e.clientX, e.clientY)
    if (cell) paintWeek(s.cycle, s.base, box(s.from, cell), s.level)
  }

  function key(weekday: number, slot: number, keyboard: boolean) {
    if (!keyboard || !loaded) return
    const k = slotKey(weekday, slot)
    paintWeek(cycle, weekOf(latest.current, cycle), [k], levelFor(k))
    save()
  }

  async function clearAll() {
    const ask = schedule.split ? `Clear ${CYCLE_NAME[cycle]}?` : 'Clear your whole week?'
    if (week.size === 0 || !(await confirm(ask, { confirm: 'Clear' }))) return
    update(withWeek(latest.current, cycle, new Map()))
    save()
  }

  function setSplit(on: boolean) {
    const current = latest.current
    if (on) {
      // Both weeks start as the usual week, so only the differences need painting.
      update({ split: true, a: current.a, b: new Map(current.a) })
      setTab(cycleWeekOf(thisWeek))
      save()
    } else if (sameWeek(current.a, current.b)) {
      update({ ...current, split: false })
      save()
    } else {
      setChoosing(true)
    }
  }

  function keep(c: Cycle) {
    const kept = weekOf(latest.current, c)
    update({ split: false, a: kept, b: new Map(kept) })
    setChoosing(false)
    save()
  }

  const slots = weekSlots(week, now)
  const look = markLook(week, slots)
  const showsThisWeek = !schedule.split || isThisWeek(cycle)

  return (
    <div className="when">
      {confirmElement}
      <section className="when-head">
        <h1>Availability</h1>
        <label className="alternate">
          <input
            type="checkbox"
            checked={schedule.split}
            disabled={!loaded || choosing}
            onChange={(e) => setSplit(e.target.checked)}
          />
          My weeks alternate
        </label>
        {choosing && (
          <div className="keep-week" role="group" aria-label="Keep which week">
            <span>Keep</span>
            <div className="segmented small">
              {([1, 2] as const).map((c) => (
                <button key={c} type="button" onClick={() => keep(c)}>
                  {CYCLE_NAME[c]}
                </button>
              ))}
            </div>
            <button type="button" className="link-button" onClick={() => setChoosing(false)}>
              Cancel
            </button>
          </div>
        )}
        {schedule.split && (
          <div className="cycle-tabs" role="tablist" aria-label="Weeks">
            {([1, 2] as const).map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={cycle === c}
                className="cycle-tab"
                onClick={() => setTab(c)}
              >
                <span className="cycle-name">{CYCLE_NAME[c]}</span>
                <span className="cycle-when">{isThisWeek(c) ? 'This week' : 'Next week'}</span>
                <span className="cycle-dates">{formatWeek(starts[c])}</span>
              </button>
            ))}
          </div>
        )}
        <p className="when-sum" style={loaded ? undefined : { visibility: 'hidden' }}>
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
            <button type="button" className="link-button" onClick={() => void clearAll()}>
              {schedule.split ? `Clear ${CYCLE_NAME[cycle]}` : 'Clear my week'}
            </button>
          </div>
        )}
      </section>

      <WeekGrid
        className={`editing${loaded ? '' : ' waiting'}`}
        look={look}
        onCell={key}
        slots={slots}
        today={showsThisWeek ? weekdayOf(localToday(now)) : undefined}
        start={schedule.split ? starts[cycle] : undefined}
        onPointerDown={start}
        onPointerMove={move}
        aria-label={
          schedule.split ? `Your ${CYCLE_NAME[cycle]}, ${formatWeek(starts[cycle])}` : 'Your usual raid week'
        }
      />
    </div>
  )
}
