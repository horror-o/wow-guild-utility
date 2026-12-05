import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { Token } from '../components/Token'
import { WeekGrid } from '../components/WeekGrid'
import { markLook, weekSlots } from '../components/weekMarks'
import { alternates, cycleStarts, cycleWeekOf, rowsIn, weekFromRows, type AvailabilityRow } from '../lib/availability'
import { useMediaQuery, useNow } from '../lib/hooks'
import { classKey } from '../lib/icons'
import { isOfficer } from '../lib/permissions'
import { firstCharacter, isNew, lastSeen, markSeen, pingsByDay, type AvailabilityPing } from '../lib/pings'
import { supabase } from '../lib/supabase'
import {
  TIME_ZONE,
  addDays,
  formatClock,
  formatWeek,
  localParts,
  localToday,
  monthName,
  sameDay,
  weekStart,
  weekdayName,
  weekdayOf,
  type Day,
} from '../lib/time'
import type { Character, Player } from '../lib/types'

/** How many pings the page loads, newest first. */
const LIMIT = 200

type Who = Pick<Player, 'id' | 'display_name'>

export function PingsPage() {
  const { player, loading } = useAuth()
  if (loading) return null
  if (!player || !isOfficer(player.role)) return <Navigate to="/" replace />
  return <PingLog me={player.id} />
}

function dayHeading(day: Day, today: Day): string {
  if (sameDay(day, today)) return 'Today'
  if (sameDay(day, addDays(today, -1))) return 'Yesterday'
  return `${weekdayName(day)} ${day.d} ${monthName(day.m)}`
}

function PingLog({ me }: { me: string }) {
  const now = useNow(60_000)
  const narrow = useMediaQuery('(max-width: 860px)')
  // What counted as seen when the page opened, so new pings stay marked during this visit.
  const [seen] = useState(() => lastSeen(me))
  const [pings, setPings] = useState<AvailabilityPing[]>([])
  const [players, setPlayers] = useState<Who[]>([])
  const [characters, setCharacters] = useState<Character[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)

  useEffect(() => {
    void Promise.all([
      supabase.from('availability_pings').select('*').order('changed_at', { ascending: false }).limit(LIMIT),
      supabase.from('players').select('id, display_name'),
      supabase.from('characters').select('*'),
    ]).then(([p, pl, c]) => {
      const list = (p.data ?? []) as AvailabilityPing[]
      setPings(list)
      setPlayers((pl.data ?? []) as Who[])
      setCharacters((c.data ?? []) as Character[])
      setError(p.error?.message ?? pl.error?.message ?? c.error?.message ?? null)
      setLoaded(true)
      if (list.length > 0) markSeen(me, list[0].changed_at)
    })
  }, [me])

  const today = localToday(now)
  const groups = useMemo(() => pingsByDay(pings), [pings])
  const names = useMemo(() => new Map(players.map((p) => [p.id, p.display_name])), [players])
  // On a wide screen the newest ping is open from the start.
  const open = pings.find((p) => p.id === picked) ?? (narrow ? undefined : pings[0])

  function who(playerId: string) {
    const character = firstCharacter(characters, playerId)
    const discord = names.get(playerId) ?? 'Someone who left'
    return { character, name: character?.name ?? discord, discord }
  }

  const week = open && <PlayerWeek key={open.player_id} playerId={open.player_id} who={who(open.player_id)} now={now} />

  return (
    <div className="pings">
      <h1>Pings</h1>
      <div className="ledger">
        {error && <p className="error">{error}</p>}
        {loaded && pings.length === 0 && !error && <p className="hint">No pings yet.</p>}
        <ol className="plain">
          {groups.map((g) => (
            <li key={`${g.day.y}-${g.day.m}-${g.day.d}`} className="ledger-day">
              <h2>{dayHeading(g.day, today)}</h2>
              <ol className="plain">
                {g.pings.map((p) => {
                  const { character, name, discord } = who(p.player_id)
                  const fresh = isNew(p, seen)
                  const { h, mi } = localParts(new Date(p.changed_at))
                  const isOpen = open?.id === p.id
                  return (
                    <li key={p.id} className={`ledger-entry${fresh ? ' new' : ''}${isOpen ? ' open' : ''}`}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setPicked(isOpen && narrow ? '' : p.id)}
                      >
                        <span className="ledger-mark" aria-hidden="true" />
                        <time dateTime={p.changed_at}>{formatClock(h, mi)}</time>
                        {character ? <Token className={character.class} size="small" /> : <span className="token-gap" />}
                        <strong className="class-colour" data-class={character ? classKey(character.class) : undefined}>
                          {name}
                        </strong>
                        {character && <span className="meta">{discord}</span>}
                        {fresh && <span className="visually-hidden">, new</span>}
                      </button>
                      {narrow && isOpen && week}
                    </li>
                  )
                })}
              </ol>
            </li>
          ))}
        </ol>
      </div>
      {!narrow && <aside className="ping-week">{week}</aside>}
    </div>
  )
}

function hours(n: number): string {
  return `${n} ${n === 1 ? 'hour' : 'hours'}`
}

function PlayerWeek({
  playerId,
  who,
  now,
}: {
  playerId: string
  who: { character?: Character; name: string }
  now: Date
}) {
  const [rows, setRows] = useState<AvailabilityRow[] | null>(null)
  const thisWeek = weekStart(localToday(now))
  const [tab, setTab] = useState<1 | 2>(() => cycleWeekOf(thisWeek))

  useEffect(() => {
    let stale = false
    void supabase
      .from('availability')
      .select('player_id, cycle_week, weekday, slot, level, time_zone, updated_at')
      .eq('player_id', playerId)
      .then(({ data }) => {
        if (stale) return
        setRows((data ?? []) as AvailabilityRow[])
      })
    return () => {
      stale = true
    }
  }, [playerId])

  const split = alternates(rows ?? [])
  const starts = cycleStarts(thisWeek)
  const week =
    rows === null
      ? null
      : split
        ? weekFromRows(rowsIn(rows.filter((r) => r.cycle_week === tab), TIME_ZONE, starts[tab]))
        : weekFromRows(rowsIn(rows, TIME_ZONE, thisWeek))
  const shown = week ?? new Map()
  const slots = weekSlots(shown, now)
  const free = [...shown.values()].filter((l) => l === 'free').length / 2
  const maybe = shown.size / 2 - free
  const isThisWeek = (c: 1 | 2) => sameDay(starts[c], thisWeek)

  return (
    <section className="ping-player">
      <header>
        <h2 className="class-colour" data-class={who.character ? classKey(who.character.class) : undefined}>
          {who.name}
        </h2>
        <p className="meta">
          {week === null ? (
            'Loading'
          ) : shown.size === 0 ? (
            'Nothing marked'
          ) : (
            <>
              <span className="free-key" aria-hidden="true" /> {hours(free)} free
              <span className="maybe-key" aria-hidden="true" /> {hours(maybe)} if needed
            </>
          )}
        </p>
      </header>
      {split && (
        <div className="cycle-tabs across" role="tablist" aria-label="Weeks">
          {([1, 2] as const).map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={tab === c}
              className="cycle-tab"
              onClick={() => setTab(c)}
            >
              <span className="cycle-name">{c === 1 ? 'Week A' : 'Week B'}</span>
              <span className="cycle-when">{isThisWeek(c) ? 'This week' : 'Next week'}</span>
              <span className="cycle-dates">{formatWeek(starts[c])}</span>
            </button>
          ))}
        </div>
      )}
      <WeekGrid
        className={`viewing${week === null ? ' waiting' : ''}`}
        look={markLook(shown, slots)}
        slots={slots}
        today={!split || isThisWeek(tab) ? weekdayOf(localToday(now)) : undefined}
        start={split ? starts[tab] : undefined}
        aria-label={split ? `${who.name}'s ${tab === 1 ? 'Week A' : 'Week B'}` : `${who.name}'s usual raid week`}
      />
    </section>
  )
}
