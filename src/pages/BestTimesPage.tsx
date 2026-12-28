import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { RoleIcon } from '../components/Icons'
import { LoadingRule, PageLoading } from '../components/Loading'
import { Segmented, type SegmentedProps } from '../components/Segmented'
import { Token } from '../components/Token'
import { WeekGrid, ZoneNote } from '../components/WeekGrid'
import {
  WEEK_ORDER,
  alternates,
  bestStarts,
  bothWeeks,
  buildPeople,
  canFill,
  crowd,
  guildWeek,
  gridHours,
  roleCounts,
  rowsForWeek,
  slotRange,
  windowLabel,
  type AvailabilityRow,
  type Person,
} from '../lib/availability'
import { RAID_ROLES, ROLE_WORDS } from '../lib/characters'
import { useNow, usePageTitle } from '../lib/hooks'
import { classKey } from '../lib/icons'
import { canViewRoster, isOfficer, isRaider } from '../lib/permissions'
import { composition } from '../lib/raids'
import { supabase } from '../lib/supabase'
import { usePlayerWeek } from '../lib/usePlayerWeek'
import { TIME_ZONE, addDays, dayKey, formatWeek, localToday, parseDayKey, weekStart, weekdayOf } from '../lib/time'
import type { Character, Player, RaidRole } from '../lib/types'

type View = 'all' | RaidRole
type Which = 'every' | 'this' | 'next'

const SIZES = [10, 20]
const LENGTHS = [4, 6, 8]
const VIEWS: { value: View; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'tank', label: 'Tanks' },
  { value: 'healer', label: 'Healers' },
  { value: 'damage', label: 'Damage' },
]
const WHICH: { value: Which; label: string }[] = [
  { value: 'every', label: 'Every week' },
  { value: 'this', label: 'This week' },
  { value: 'next', label: 'Next week' },
]

interface Spot {
  weekday: number
  slot: number
}

/** Cells come in five steps of red, counted against the busiest half hour. */
const STEPS = 5

/** 0 is nobody free. */
function step(count: number, max: number): number {
  return count <= 0 ? 0 : Math.min(STEPS, Math.ceil((count / max) * STEPS))
}

/** The smallest count in each step, for the key under the grid. */
function stepStarts(max: number): number[] {
  return Array.from({ length: STEPS }, (_, i) => Math.floor((i / STEPS) * max) + 1).filter(
    (n, i, all) => n <= max && all.indexOf(n) === i,
  )
}

function byRole(a: Person, b: Person): number {
  const ra = a.main ? RAID_ROLES.indexOf(a.main.role) : 3
  const rb = b.main ? RAID_ROLES.indexOf(b.main.role) : 3
  return ra - rb || a.name.localeCompare(b.name)
}

export function BestTimesPage() {
  usePageTitle('Best times')
  const { player: me, loading } = useAuth()
  const now = useNow(60_000)
  const allowed = canViewRoster(me?.role)
  const [players, setPlayers] = useState<Pick<Player, 'id' | 'display_name' | 'role' | 'has_login'>[]>([])
  const [characters, setCharacters] = useState<Character[]>([])
  const [rows, setRows] = useState<AvailabilityRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [size, setSize] = useState(10)
  const [length, setLength] = useState(6)
  const [view, setView] = useState<View>('all')
  const [which, setWhich] = useState<Which>('every')
  const [picked, setPicked] = useState<Spot | null>(null)
  const [hovered, setHovered] = useState<Spot | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [weekDialog, showWeek] = usePlayerWeek()

  useEffect(() => {
    if (!allowed) return
    void Promise.all([
      supabase.from('players').select('id, display_name, role, has_login').order('display_name'),
      supabase.from('characters').select('*'),
      supabase.from('availability').select('*'),
    ]).then(([p, c, a]) => {
      // Only raiders and up count here. Members' weeks are in the data download.
      const raiders = ((p.data ?? []) as Pick<Player, 'id' | 'display_name' | 'role' | 'has_login'>[]).filter(
        (x) => isRaider(x.role) && x.has_login,
      )
      const ids = new Set(raiders.map((x) => x.id))
      setPlayers(raiders)
      setCharacters((c.data ?? []) as Character[])
      setRows(((a.data ?? []) as AvailabilityRow[]).filter((r) => ids.has(r.player_id)))
      setError(p.error?.message ?? c.error?.message ?? a.error?.message ?? null)
      setLoaded(true)
    })
  }, [allowed])

  const people = useMemo(() => buildPeople(players, characters), [players, characters])
  // Everyone entered their week in their own zone. Show it all in this device's.
  const weekKey = dayKey(weekStart(localToday(now)))
  const thisWeek = useMemo(() => parseDayKey(weekKey) ?? weekStart(localToday()), [weekKey])
  const nextWeek = useMemo(() => addDays(thisWeek, 7), [thisWeek])
  // Some people's weeks alternate. Every week counts them only where they are free in both.
  const twoWeeks = useMemo(() => alternates(rows), [rows])
  const shown: Which = twoWeeks ? which : 'every'
  const week = shown === 'next' ? nextWeek : thisWeek
  const index = useMemo(() => {
    if (shown !== 'every') return guildWeek(rowsForWeek(rows, TIME_ZONE, week))
    const first = guildWeek(rowsForWeek(rows, TIME_ZONE, thisWeek))
    return twoWeeks ? bothWeeks(first, guildWeek(rowsForWeek(rows, TIME_ZONE, nextWeek))) : first
  }, [rows, shown, week, thisWeek, nextWeek, twoWeeks])
  // The guild's raid hours, 9 am to 2 am in Adelaide, in this device's time.
  const range = useMemo(() => gridHours(TIME_ZONE, week), [week])
  const slots = useMemo(() => slotRange(range.first, range.last), [range])
  const responded = useMemo(() => new Set(rows.map((r) => r.player_id)), [rows])
  const missing = people.filter((p) => !responded.has(p.id))
  const starts = useMemo(
    () => bestStarts(index, people, size, length, range),
    [index, people, size, length, range],
  )

  // Per cell: who is free for that half hour, and whether a full team can start there.
  const cells = useMemo(() => {
    const map = new Map<string, { count: number; maybe: number; team: 'yes' | 'if-needed' | null }>()
    let max = 1
    for (const weekday of WEEK_ORDER) {
      for (const slot of slots) {
        const here = crowd(index, people, weekday, slot)
        const counted = view === 'all' ? here.free : here.free.filter((p) => p.roles.has(view))
        const maybe = view === 'all' ? here.maybe : here.maybe.filter((p) => p.roles.has(view))
        let team: 'yes' | 'if-needed' | null = null
        if (here.free.length + here.maybe.length >= size && slot + length - 1 <= range.last) {
          const window = crowd(index, people, weekday, slot, length)
          if (canFill(window.free, size)) team = 'yes'
          else if (canFill([...window.free, ...window.maybe], size)) team = 'if-needed'
        }
        map.set(`${weekday}:${slot}`, { count: counted.length, maybe: maybe.length, team })
        max = Math.max(max, counted.length)
      }
    }
    return { map, max }
  }, [index, people, view, size, length, slots, range])

  if (loading) return <PageLoading title="Best times" />
  if (!allowed) return <Navigate to="/" replace />

  const focus = hovered ?? picked ?? (starts[0] ? { weekday: starts[0].weekday, slot: starts[0].slot } : null)
  const focusLength = focus ? Math.min(length, range.last - focus.slot + 1) : length
  const focusCrowd = focus ? crowd(index, people, focus.weekday, focus.slot, focusLength) : null

  // Raid leaders see who is free, but only officers and the GM open someone's own week.
  const seeWeek = !isOfficer(me?.role) ? undefined : (p: Person) =>
    showWeek({
      who: { id: p.id, character: p.main ?? undefined, name: p.main?.name ?? p.name },
      window: focus && { ...focus, length: focusLength, week: shown === 'every' ? undefined : week },
    })

  // Everyone else who filled in their week, so officers can open anyone's.
  const busy =
    seeWeek && focusCrowd
      ? people.filter((p) => responded.has(p.id) && !focusCrowd.free.includes(p) && !focusCrowd.maybe.includes(p))
      : []

  const look = (weekday: number, slot: number) => {
    const cell = cells.map.get(`${weekday}:${slot}`)
    if (!cell) return {}
    const band = step(cell.count, cells.max)
    const isFocus = focus && focus.weekday === weekday && focus.slot === slot
    return {
      className: [
        band > 0 ? `step-${band}` : cell.maybe > 0 ? 'hatched' : '',
        cell.team ? `team ${cell.team}` : '',
        isFocus ? 'focus' : '',
      ]
        .filter(Boolean)
        .join(' '),
      state: `${cell.count} free${cell.maybe ? `, ${cell.maybe} if needed` : ''}${cell.team === 'yes' ? ', full team' : ''}`,
      content: cell.count > 0 || cell.maybe > 0 ? (
        <>
          {cell.count > 0 && <span className="n">{cell.count}</span>}
          {cell.maybe > 0 && <span className="m">+{cell.maybe}</span>}
        </>
      ) : null,
    }
  }

  return (
    <div className="best">
      {weekDialog}
      <header className="best-head">
        <h1>Best times</h1>
        {loaded ? (
          <p className="meta">
            {responded.size} of {people.length} have filled in their week
          </p>
        ) : (
          <LoadingRule />
        )}
      </header>

      <div className="best-tools">
        {twoWeeks && (
          <div className="tool">
            <Tool label="Week" options={WHICH} value={which} onChange={setWhich} />
            {shown !== 'every' && <span className="tool-label">{formatWeek(week)}</span>}
          </div>
        )}
        <Tool label="Team" options={SIZES.map((s) => ({ value: s, label: String(s) }))} value={size} onChange={setSize} />
        <Tool
          label="Raid length"
          options={LENGTHS.map((l) => ({ value: l, label: `${l / 2}h` }))}
          value={length}
          onChange={setLength}
        />
        <Tool label="Show" options={VIEWS} value={view} onChange={setView} />
      </div>

      <div className="best-grid">
        <ZoneNote lead="Everyone's hours in your local time:" week={week} />
        <WeekGrid
          className="heat"
          look={look}
          slots={slots}
          today={shown === 'next' ? undefined : weekdayOf(localToday(now))}
          start={shown === 'every' ? undefined : week}
          window={focus ? { ...focus, length: focusLength } : null}
          onCell={(weekday, slot) =>
            setPicked((p) => (p && p.weekday === weekday && p.slot === slot ? null : { weekday, slot }))
          }
          onPointerOver={(e) => {
            if (e.pointerType !== 'mouse') return
            const el = (e.target as HTMLElement).closest<HTMLElement>('.wg-cell')
            if (el) setHovered({ weekday: Number(el.dataset.weekday), slot: Number(el.dataset.slot) })
          }}
          onPointerLeave={() => setHovered(null)}
          aria-label="Who is free each half hour"
        />
        <p className="heat-key meta">
          <span>
            Free
            <span className="heat-scale" aria-hidden="true">
              {stepStarts(cells.max).map((n) => (
                <span key={n} className={`step-${step(n, cells.max)}`}>
                  {n}
                </span>
              ))}
            </span>
          </span>
          <span>
            <span className="hatch" aria-hidden="true" />
            only if needed
          </span>
          <span>
            <span className="key-diamond" aria-hidden="true" /> full team for the whole raid
          </span>
          <span>
            <span className="key-diamond if-needed" aria-hidden="true" /> with the if needed people
          </span>
        </p>
        {error && <p className="error">{error}</p>}
      </div>

      <aside className="best-side">
        <section>
          <h2 className="section-label">Best starts</h2>
          {!loaded ? null : starts.length === 0 ? (
            <p className="hint">Nobody has marked a time yet.</p>
          ) : (
            <ol className="starts">
              {starts.map((s, i) => {
                const active = focus?.weekday === s.weekday && focus.slot === s.slot
                return (
                  <li key={`${s.weekday}:${s.slot}`}>
                    <button
                      type="button"
                      className={`start${active ? ' active' : ''}`}
                      onClick={() => setPicked({ weekday: s.weekday, slot: s.slot })}
                    >
                      <span className="rank">{i + 1}</span>
                      <span className="start-when">{windowLabel(s.weekday, s.slot, s.length)}</span>
                      <span className={`verdict ${s.team ? 'good' : s.teamIfNeeded ? 'close' : 'short'}`}>
                        {s.free.length} free{s.maybe.length > 0 ? `, ${s.maybe.length} if needed` : ''}
                        {s.team ? ', full team' : s.teamIfNeeded ? ', full team if needed' : ''}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          )}
        </section>

        {focus && focusCrowd && (
          <section className="focus-window" aria-live="polite">
            <h2>{windowLabel(focus.weekday, focus.slot, focusLength)}</h2>
            <RoleNeeds free={focusCrowd.free} maybe={focusCrowd.maybe} size={size} />
            <PeopleList title="Free the whole time" people={focusCrowd.free} onPick={seeWeek} />
            {focusCrowd.maybe.length > 0 && <PeopleList title="If needed" people={focusCrowd.maybe} onPick={seeWeek} maybe />}
            {focusCrowd.free.length === 0 && focusCrowd.maybe.length === 0 && <p className="hint">Nobody is free then.</p>}
            <PeopleList title="Not free" people={busy} onPick={seeWeek} />
          </section>
        )}

        {missing.length > 0 && (
          <section>
            <h2 className="section-label">Not filled in</h2>
            <p className="missing">{missing.map((p) => p.name).join(', ')}</p>
          </section>
        )}
      </aside>
    </div>
  )
}

/** A labelled row of buttons in the bar above the heatmap. */
function Tool<T extends string | number>(props: SegmentedProps<T>) {
  return (
    <div className="tool">
      <span className="tool-label">{props.label}</span>
      <Segmented {...props} />
    </div>
  )
}

/** People free out of the team size, then each role counting alts, like tanks 2 of 2. */
function RoleNeeds({ free, maybe, size }: { free: Person[]; maybe: Person[]; size: number }) {
  const want = composition(size)
  const have = roleCounts(free)
  const extra = roleCounts(maybe)
  const team = canFill(free, size)
  return (
    <div className="needs">
      <p className={team ? 'notice' : canFill([...free, ...maybe], size) ? 'close' : 'error'}>
        {team
          ? `Enough for a team of ${size}`
          : canFill([...free, ...maybe], size)
            ? `Enough for ${size} with the if needed people`
            : `Not enough for ${size}`}
      </p>
      <ul className="plain need-list">
        <li className={free.length >= size ? 'met' : 'short'}>
          <span className="count">{free.length}</span>
          <span className="of">
            of {size}
            {maybe.length > 0 ? ` +${maybe.length}` : ''}
          </span>
        </li>
        {RAID_ROLES.map((r) => (
          <li key={r} className={have[r] >= want[r] ? 'met' : 'short'}>
            <RoleIcon role={r} size={15} />
            <span className="count">{have[r]}</span>
            <span className="of">
              of {want[r]}
              {extra[r] > 0 ? ` +${extra[r]}` : ''}
            </span>
            <span className="visually-hidden">{ROLE_WORDS[r].label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function PeopleList({
  title,
  people,
  onPick,
  maybe,
}: {
  title: string
  people: Person[]
  /** Opens someone's own week, for those who may see it. */
  onPick?: (person: Person) => void
  maybe?: boolean
}) {
  if (people.length === 0) return null
  return (
    <div>
      <div className="section-label">{title}</div>
      <ul className={`plain people${maybe ? ' maybe' : ''}`}>
        {[...people].sort(byRole).map((p) => (
          <li key={p.id} data-class={p.main ? classKey(p.main.class) : undefined}>
            <Token className={p.main?.class} size="small" />
            {onPick ? (
              <button
                type="button"
                className="who name-button"
                title={`${p.main?.name ?? p.name}'s availability`}
                onClick={() => onPick(p)}
              >
                <PersonName person={p} />
              </button>
            ) : (
              <span className="who">
                <PersonName person={p} />
              </span>
            )}
            <span className="roles" aria-label={[...p.roles].join(', ')}>
              {RAID_ROLES.filter((r) => p.roles.has(r)).map((r) => (
                <RoleIcon key={r} role={r} size={13} />
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Their main in the class colour, then who plays it. */
function PersonName({ person }: { person: Person }) {
  return (
    <>
      <strong className="class-colour">{person.main?.name ?? person.name}</strong>
      {person.main && <span className="meta"> {person.name}</span>}
    </>
  )
}
