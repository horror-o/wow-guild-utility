import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { LoadingRule, PageLoading } from '../components/Loading'
import { Token } from '../components/Token'
import { WeekGrid } from '../components/WeekGrid'
import { markLook, weekSlots } from '../components/weekMarks'
import { alternates, cycleStarts, cycleWeekOf, rowsIn, weekFromRows, type AvailabilityRow } from '../lib/availability'
import { useMediaQuery, useNow, usePageTitle } from '../lib/hooks'
import { classKey } from '../lib/icons'
import { isOfficer } from '../lib/permissions'
import { firstCharacter, isNew, lastSeen, markSeen, pingSummary, pingsByDay, type AvailabilityPing } from '../lib/pings'
import { supabase } from '../lib/supabase'
import {
  TIME_ZONE,
  addDays,
  dayKey,
  formatClock,
  formatRaidTime,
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
import type { Character, Player, Raid, Signup } from '../lib/types'

/** How many pings the page loads, newest first. */
const LIMIT = 200

type Who = Pick<Player, 'id' | 'display_name'>

export function PingsPage() {
  usePageTitle('Pings')
  const { player, loading } = useAuth()
  if (loading) return <PageLoading title="Pings" />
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
  const [raids, setRaids] = useState<Raid[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)

  useEffect(() => {
    void Promise.all([
      supabase.from('availability_pings').select('*').order('changed_at', { ascending: false }).limit(LIMIT),
      supabase.from('players').select('id, display_name'),
      supabase.from('characters').select('*'),
    ]).then(async ([p, pl, c]) => {
      const list = (p.data ?? []) as AvailabilityPing[]
      const raidIds = [...new Set(list.flatMap((ping) => (ping.raid_id ? [ping.raid_id] : [])))]
      const r = raidIds.length > 0 ? await supabase.from('raids').select('*').in('id', raidIds) : null
      setPings(list)
      setPlayers((pl.data ?? []) as Who[])
      setCharacters((c.data ?? []) as Character[])
      setRaids((r?.data ?? []) as Raid[])
      setError(p.error?.message ?? pl.error?.message ?? c.error?.message ?? r?.error?.message ?? null)
      setLoaded(true)
      if (list.length > 0) markSeen(me, list[0].changed_at)
    })
  }, [me])

  const today = localToday(now)
  const groups = useMemo(() => pingsByDay(pings), [pings])
  const names = useMemo(() => new Map(players.map((p) => [p.id, p.display_name])), [players])
  // On a wide screen the newest ping is open from the start.
  const open = pings.find((p) => p.id === picked) ?? (narrow ? undefined : pings[0])

  const raidById = useMemo(() => new Map(raids.map((r) => [r.id, r])), [raids])
  const characterById = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters])

  function who(playerId: string) {
    const character = firstCharacter(characters, playerId)
    const discord = names.get(playerId) ?? 'Someone who left'
    return { character, name: character?.name ?? discord, discord }
  }

  const week =
    open &&
    (open.kind === 'signup' ? (
      <RaidPing key={open.id} ping={open} raid={open.raid_id ? raidById.get(open.raid_id) : undefined} who={who(open.player_id)} />
    ) : open.kind === 'claim' ? (
      <ClaimPing
        key={open.id}
        who={who(open.player_id)}
        claimed={open.character_id ? characterById.get(open.character_id) : undefined}
      />
    ) : (
      <PlayerWeek key={open.player_id} playerId={open.player_id} who={who(open.player_id)} now={now} />
    ))

  return (
    <div className="pings">
      <h1>Pings</h1>
      <div className="ledger">
        {error && <p className="error">{error}</p>}
        {!loaded && <LoadingRule />}
        {loaded && pings.length === 0 && !error && <p className="hint">No pings yet.</p>}
        <ol className="plain">
          {groups.map((g) => (
            <li key={`${g.day.y}-${g.day.m}-${g.day.d}`} className="ledger-day">
              <h2>{dayHeading(g.day, today)}</h2>
              <ol className="plain">
                {g.pings.map((p) => {
                  const { character, name } = who(p.player_id)
                  const what = pingSummary(p, p.raid_id ? raidById.get(p.raid_id) : undefined)
                  const fresh = isNew(p, seen)
                  const { h, mi } = localParts(new Date(p.changed_at))
                  const isOpen = open?.id === p.id
                  return (
                    <li
                      key={p.id}
                      className={`ledger-entry${fresh ? ' new' : ''}${isOpen ? ' open' : ''}`}
                      data-kind={p.kind === 'signup' && p.answer === 'absent' ? 'out' : p.kind}
                    >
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
                        <span className="meta">{what}</span>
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

type Person = { character?: Character; name: string; discord: string }

function PingHeader({ who }: { who: Person }) {
  return (
    <header>
      <h2 className="class-colour" data-class={who.character ? classKey(who.character.class) : undefined}>
        {who.name}
      </h2>
      {who.character && <p className="meta">{who.discord}</p>}
    </header>
  )
}

const ANSWER_NOW: Record<Signup['answer'], string> = {
  coming: 'Coming',
  maybe: 'Maybe',
  absent: "Can't make it",
}

/** A raider can't make a raid, or can again. Shows the raid and where things stand now. */
function RaidPing({ ping, raid, who }: { ping: AvailabilityPing; raid: Raid | undefined; who: Person }) {
  const [signups, setSignups] = useState<Signup[] | null>(null)

  useEffect(() => {
    if (!raid) return
    let stale = false
    void supabase
      .from('raid_signups')
      .select('*')
      .eq('raid_id', raid.id)
      .then(({ data }) => {
        if (!stale) setSignups((data ?? []) as Signup[])
      })
    return () => {
      stale = true
    }
  }, [raid])

  if (!raid) {
    return (
      <section className="ping-player">
        <PingHeader who={who} />
        <p className="hint">That raid was cancelled.</p>
      </section>
    )
  }

  const theirs = signups?.find((s) => s.player_id === ping.player_id)
  const coming = signups?.filter((s) => s.answer !== 'absent').length ?? 0
  const start = new Date(raid.starts_at)
  const week = dayKey(weekStart(localToday(start)))

  return (
    <section className="ping-player">
      <PingHeader who={who} />
      <div className="ping-raid">
        <h3>
          {raid.title}
          <span className="instance">{raid.instance}</span>
        </h3>
        <p>{formatRaidTime(start)}</p>
        {signups && (
          <dl>
            <dt>Now</dt>
            <dd data-answer={theirs?.answer ?? 'absent'}>{theirs ? ANSWER_NOW[theirs.answer] : 'Not signed up'}</dd>
            <dt>Signed up</dt>
            <dd>
              {coming} for {raid.size} places
            </dd>
          </dl>
        )}
        <Link className="button small" to={`/?week=${week}&raid=${raid.id}`}>
          Open the raid
        </Link>
      </div>
    </section>
  )
}

/** Someone added a character the officers had set up, with no Discord username to check against. */
function ClaimPing({ who, claimed }: { who: Person; claimed: Character | undefined }) {
  return (
    <section className="ping-player">
      <PingHeader who={who} />
      <p>
        {claimed?.name ?? 'A character'} was linked by name to the Discord account <strong>{who.discord}</strong>.
      </p>
      <Link className="button small quiet" to="/roster">
        Roster
      </Link>
    </section>
  )
}

function PlayerWeek({ playerId, who, now }: { playerId: string; who: Person; now: Date }) {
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
