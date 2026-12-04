import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { TIME_ZONE, dayKey, localToday, type Day } from './time'
import type { Character } from './types'

// Pings tell the GM and officers that a player changed their availability.
// The database decides when a change pings (see the availability_pings
// migration). Which pings an officer has already looked at is kept in their
// browser only.

export interface AvailabilityPing {
  id: string
  player_id: string
  changed_at: string
}

/** The character a player made first, which officers know them by. */
export function firstCharacter<T extends Pick<Character, 'owner_id' | 'created_at' | 'name'>>(
  characters: T[],
  playerId: string,
): T | undefined {
  let first: T | undefined
  for (const c of characters) {
    if (c.owner_id !== playerId) continue
    if (!first || c.created_at < first.created_at || (c.created_at === first.created_at && c.name < first.name)) first = c
  }
  return first
}

/** Pings by the day they happened in `zone`, newest day first. Keeps the order within each day. */
export function pingsByDay<T extends Pick<AvailabilityPing, 'changed_at'>>(
  pings: T[],
  zone = TIME_ZONE,
): { day: Day; pings: T[] }[] {
  const days = new Map<string, { day: Day; pings: T[] }>()
  for (const p of pings) {
    const day = localToday(new Date(p.changed_at), zone)
    const key = dayKey(day)
    const group = days.get(key) ?? { day, pings: [] }
    group.pings.push(p)
    days.set(key, group)
  }
  return [...days.entries()].sort(([a], [b]) => (a < b ? 1 : -1)).map(([, group]) => group)
}

const SEEN_KEY = 'tf-pings-seen'
const SEEN_EVENT = 'tf-pings-seen'

/** When this officer last opened the pings, on this device. */
export function lastSeen(playerId: string): string | null {
  try {
    return localStorage.getItem(`${SEEN_KEY}:${playerId}`)
  } catch {
    return null
  }
}

export function markSeen(playerId: string, at: string): void {
  try {
    localStorage.setItem(`${SEEN_KEY}:${playerId}`, at)
  } catch {
    // Private windows can refuse storage. Pings then show as new each visit.
  }
  window.dispatchEvent(new Event(SEEN_EVENT))
}

/** True if the ping came after `seen`. Everything is new to someone who has never looked. */
export function isNew(ping: Pick<AvailabilityPing, 'changed_at'>, seen: string | null): boolean {
  return seen === null || new Date(ping.changed_at).getTime() > new Date(seen).getTime()
}

/** How many pings came in since this officer last looked. Checked again whenever `refresh` changes. */
export function useNewPingCount(playerId: string | undefined, enabled: boolean, refresh: unknown): number {
  const [count, setCount] = useState(0)
  const [seenTick, setSeenTick] = useState(0)

  useEffect(() => {
    const bump = () => setSeenTick((n) => n + 1)
    window.addEventListener(SEEN_EVENT, bump)
    return () => window.removeEventListener(SEEN_EVENT, bump)
  }, [])

  useEffect(() => {
    if (!enabled || !playerId) return
    let stale = false
    const seen = lastSeen(playerId)
    let query = supabase.from('availability_pings').select('id', { count: 'exact', head: true })
    if (seen) query = query.gt('changed_at', seen)
    void query.then(({ count: n }) => {
      if (!stale) setCount(n ?? 0)
    })
    return () => {
      stale = true
    }
  }, [playerId, enabled, refresh, seenTick])

  return enabled ? count : 0
}
