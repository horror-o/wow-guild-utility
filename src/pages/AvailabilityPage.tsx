import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { PageLoading } from '../components/Loading'
import { Walkthrough, type Scene, type Tour } from '../components/Walkthrough'
import { WeekGrid, ZoneNote } from '../components/WeekGrid'
import { markLook, weekSlots } from '../components/weekMarks'
import {
  WEEK_ORDER,
  alternates,
  cycleStarts,
  cycleWeekOf,
  gridHours,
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
import { useConfirm } from '../lib/useConfirm'
import { availabilityDemo, dragPath, markWalkthroughSeen, seenWalkthrough, type Cell } from '../lib/walkthrough'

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

/** What a stroke starting on `key` paints. Painting over the same mark rubs it out, so a tap toggles. */
function strokeLevel(brush: Brush, week: Week, key: number): Level | null {
  if (brush === 'clear') return null
  return week.get(key) === brush ? null : brush
}

/** The practice week the walkthrough paints. Brush is null until the hand picks one. */
interface Demo {
  week: Week
  brush: Brush | null
}

function cellEl(c: Cell): Element {
  const el = document.querySelector(`.week-grid .wg-cell[data-weekday="${c.weekday}"][data-slot="${c.slot}"]`)
  if (!el) throw new Error(`No cell for ${c.weekday} ${c.slot}`)
  return el
}

function find(selector: string): Element {
  const el = document.querySelector(selector)
  if (!el) throw new Error(`Nothing at ${selector}`)
  return el
}

/** On phones the brushes stick to the top of the window, so keep clear of them. */
function stuckTools(): number {
  const tools = document.querySelector('.when-tools')
  return tools && getComputedStyle(tools).position === 'sticky' ? tools.getBoundingClientRect().height : 0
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
  const [demo, setDemo] = useState<Demo | null>(null)
  const demoNow = useRef<Demo | null>(null)
  const canFill = canFillAvailability(player?.role)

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

  const showDemo = useCallback((next: Demo | null) => {
    demoNow.current = next
    setDemo(next)
  }, [])

  // The walkthrough plays by itself the first time a player opens the page on this device.
  useEffect(() => {
    if (!loaded || !me || !canFill || seenWalkthrough('availability', me)) return
    let timer = 0
    const begin = () => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', begin)
      timer = window.setTimeout(() => {
        markWalkthroughSeen('availability', me)
        showDemo({ week: new Map(), brush: null })
      }, 900)
    }
    document.addEventListener('visibilitychange', begin)
    begin()
    return () => {
      document.removeEventListener('visibilitychange', begin)
      window.clearTimeout(timer)
    }
  }, [loaded, me, canFill, showDemo])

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
  if (!canFill) {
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
    return strokeLevel(brush, weekOf(latest.current, cycle), key)
  }

  function paintWeek(c: Cycle, base: Week, keys: number[], level: Level | null) {
    update(withWeek(latest.current, c, paint(base, keys, level)))
  }

  function start(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !loaded || demo) return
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
    if (!keyboard || !loaded || demo) return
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

  // Rows follow the saved week, so the grid keeps its shape while the walkthrough paints.
  const slots = weekSlots(week, now)
  const shown = demo ? demo.week : week
  // No brush is lit in the walkthrough until the hand picks one.
  const shownBrush = demo ? demo.brush : brush
  const look = markLook(shown, slots)
  const showsThisWeek = !schedule.split || isThisWeek(cycle)

  /** The walkthrough: a white hand paints a practice week, then points out the rest of the page. */
  function scenes(): Scene[] {
    const plan = availabilityDemo(gridHours(TIME_ZONE, thisWeek).first)
    const verb = window.matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click'
    const pick = (b: Brush) => () => showDemo({ week: demoNow.current?.week ?? new Map(), brush: b })

    /** Starts a stroke on `from` the way a real one would, returning a painter for wherever it reaches. */
    function strokeFrom(from: Cell): (to: Cell) => void {
      const base = demoNow.current?.week ?? new Map<number, Level>()
      const level = strokeLevel(demoNow.current?.brush ?? brush, base, slotKey(from.weekday, from.slot))
      const to = (c: Cell) => showDemo({ brush: demoNow.current?.brush ?? null, week: paint(base, box(from, c), level) })
      to(from)
      return to
    }

    async function drag(t: Tour, [from, to]: Cell[]) {
      const path = dragPath(from, to)
      await t.reveal(cellEl(from), cellEl(to))
      await t.move(cellEl(from))
      await t.wait(250)
      await t.press()
      const reach = strokeFrom(from)
      let prev = from
      for (const c of path.slice(1)) {
        // Paint each cell as the fingertip crosses into it.
        const across = Math.sign(WEEK_ORDER.indexOf(c.weekday) - WEEK_ORDER.indexOf(prev.weekday))
        const down = Math.sign(c.slot - prev.slot)
        await t.slide(cellEl(c), 150, [0.5 - across / 2, 0.5 - down / 2])
        reach(c)
        await t.slide(cellEl(c), 150)
        prev = c
      }
      await t.wait(250)
      await t.release()
    }

    async function tap(t: Tour, c: Cell) {
      await t.move(cellEl(c))
      await t.wait(250)
      await t.press()
      strokeFrom(c)
      await t.wait(150)
      await t.release()
    }

    return [
      {
        line: "Here's how to mark the times you can raid. It's only practice, so nothing gets saved.",
        act: (t) => t.appear(cellEl({ weekday: 0, slot: plan.free[0].slot - 6 })),
      },
      {
        line: 'Pick Free for the times you can raid.',
        act: (t) => t.click(find('.brushes .brush-free'), pick('free')),
      },
      {
        line: 'Press and drag down the grid to paint them in.',
        act: (t) => drag(t, plan.free),
      },
      {
        line: 'Drag across to paint more than one day at once.',
        act: (t) => drag(t, plan.across),
      },
      {
        line: 'If needed is for times you could make at a push.',
        act: async (t) => {
          await t.click(find('.brushes .brush-maybe'), pick('maybe'))
          await drag(t, plan.maybe)
        },
      },
      {
        line: `${verb} a mark with the same brush to rub it out.`,
        act: (t) => tap(t, plan.rubOut),
      },
      {
        line: 'Clear rubs out whatever you drag over.',
        act: async (t) => {
          await t.click(find('.brushes .brush-clear'), pick('clear'))
          await drag(t, plan.clear)
        },
      },
      {
        line: schedule.split
          ? `${verb} Clear ${CYCLE_NAME[cycle]} to wipe that week and start over.`
          : `${verb} Clear my week to wipe the lot and start over.`,
        act: (t) => t.move(find('.when-links .link-button'), 1100, [0.5, 0.65]),
      },
      {
        line: "Your hours add up here. When it's for real, every change saves by itself.",
        act: (t) => t.move(find('.when-sum'), 1100, [0.3, 0.5]),
      },
      schedule.split
        ? {
            line: 'Your weeks alternate, so Week A and Week B each get a grid of their own.',
            act: (t) => t.move(find('.cycle-tabs'), 1100, [0.5, 0.3]),
          }
        : {
            line: 'If your weeks alternate, tick this and fill in a Week A and a Week B.',
            act: (t) => t.move(find('.alternate input')),
          },
      {
        line: `${verb} ? any time to watch this again.`,
        act: (t) => t.move(find('.help-button')),
      },
    ]
  }

  return (
    <div className="when" inert={demo !== null}>
      {confirmElement}
      {demo && <Walkthrough scenes={scenes()} onEnd={() => showDemo(null)} topInset={stuckTools} />}
      <section className="when-head">
        <div className="when-title">
          <h1>Availability</h1>
          <button
            type="button"
            className="help-button"
            aria-label="Show me how"
            title="Show me how"
            disabled={!loaded}
            onClick={() => showDemo({ week: new Map(), brush: null })}
          >
            <span aria-hidden="true">?</span>
          </button>
        </div>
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
          <span className="free-key" aria-hidden="true" /> {hours(shown, 'free')} free
          <br />
          <span className="maybe-key" aria-hidden="true" /> {hours(shown, 'maybe')} if needed
        </p>
        <div className="when-tools">
          <div className="segmented brushes" role="group" aria-label="Brush">
            {BRUSHES.map((b) => (
              <button
                key={b.value}
                type="button"
                aria-pressed={shownBrush === b.value}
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
        {shown.size > 0 && (
          <div className="when-links">
            <button type="button" className="link-button" onClick={() => void clearAll()}>
              {schedule.split ? `Clear ${CYCLE_NAME[cycle]}` : 'Clear my week'}
            </button>
          </div>
        )}
      </section>

      <div className="when-grid">
        <ZoneNote lead="Your local time:" week={schedule.split ? starts[cycle] : thisWeek}>
          Other players see your hours in their own time.
        </ZoneNote>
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
    </div>
  )
}
