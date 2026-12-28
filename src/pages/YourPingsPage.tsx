import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { LoadingRule, PageLoading } from '../components/Loading'
import { useNow, usePageTitle } from '../lib/hooks'
import { dayHeading, pingsByDay } from '../lib/pings'
import { markPingsSeen, pingNews, type PlayerPing } from '../lib/playerPings'
import { raidName, raidPath } from '../lib/raids'
import { supabase } from '../lib/supabase'
import { dayKey, formatClock, formatRaidTime, localParts, localToday } from '../lib/time'
import type { Raid } from '../lib/types'

/** How many pings the page loads, newest first. */
const LIMIT = 100

export function YourPingsPage() {
  usePageTitle('Your pings')
  const { player, loading } = useAuth()
  if (loading) return <PageLoading title="Your pings" />
  if (!player) return <Navigate to="/" replace />
  return <YourPings key={player.id} me={player.id} />
}

function YourPings({ me }: { me: string }) {
  const today = localToday(useNow(60_000))
  const [pings, setPings] = useState<PlayerPing[]>([])
  const [raids, setRaids] = useState<Map<string, Raid>>(new Map())
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let stale = false
    void supabase
      .from('player_pings')
      .select('*')
      .eq('player_id', me)
      .order('changed_at', { ascending: false })
      .limit(LIMIT)
      .then(async (p) => {
        const list = (p.data ?? []) as PlayerPing[]
        const raidIds = [...new Set(list.flatMap((ping) => (ping.raid_id ? [ping.raid_id] : [])))]
        const r = raidIds.length > 0 ? await supabase.from('raids').select('*').in('id', raidIds) : null
        if (stale) return
        setPings(list)
        setRaids(new Map(((r?.data ?? []) as Raid[]).map((raid) => [raid.id, raid])))
        setError(p.error?.message ?? r?.error?.message ?? null)
        setLoaded(true)
        if (!r?.error && list.some((ping) => !ping.seen_at)) void markPingsSeen(me, list[0].changed_at)
      })
    return () => {
      stale = true
    }
  }, [me])

  const days = useMemo(() => pingsByDay(pings), [pings])

  return (
    <div className="your-pings">
      <h1>Your pings</h1>
      {error && <p className="error">{error}</p>}
      {!loaded && <LoadingRule />}
      {loaded && pings.length === 0 && !error && <p className="hint">No pings yet.</p>}
      <ol className="plain">
        {days.map((g) => (
          <li key={dayKey(g.day)} className="ledger-day">
            <h2>{dayHeading(g.day, today)}</h2>
            <ol className="plain">
              {g.pings.map((p) => (
                <RaidLine key={p.id} ping={p} raid={p.raid_id ? raids.get(p.raid_id) : undefined} />
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </div>
  )
}

function RaidLine({ ping, raid }: { ping: PlayerPing; raid: Raid | undefined }) {
  // A cancelled raid is only known from its ping.
  const about =
    raid ??
    (ping.instance && ping.starts_at
      ? { instance: ping.instance, title: ping.title ?? '', starts_at: ping.starts_at }
      : null)
  if (!about) return null
  const { text, tone } = pingNews(ping)
  const { h, mi } = localParts(new Date(ping.changed_at))
  const line = (
    <>
      <span className="ledger-mark" aria-hidden="true" />
      <time dateTime={ping.changed_at}>{formatClock(h, mi)}</time>
      <span className="raid-line-what">
        <strong>{raidName(about)}</strong>
        <span className="meta">{formatRaidTime(new Date(about.starts_at))}</span>
      </span>
      <span className="raid-line-news" data-tone={tone}>
        {text}
      </span>
      {!ping.seen_at && <span className="visually-hidden">, new</span>}
    </>
  )
  return (
    <li className={`ledger-entry${ping.seen_at ? '' : ' new'}`}>
      {raid ? (
        <Link className="raid-line" to={raidPath(raid)}>
          {line}
        </Link>
      ) : (
        <div className="raid-line">{line}</div>
      )}
    </li>
  )
}
