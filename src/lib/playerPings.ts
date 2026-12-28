import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { SignupAnswer, SignupPlacement } from './types'

// Pings for one player: a new raid, a leader changing their signup, or a raid
// they signed up for being cancelled. The database writes them and keeps which
// ones they've seen, so a phone and a computer agree.

export interface PlayerPing {
  id: string
  player_id: string
  kind: 'raid' | 'signup' | 'cancelled'
  /** Null once the raid is cancelled. */
  raid_id: string | null
  changed_at: string
  seen_at: string | null
  /** For a signup ping: the signup when the player last looked. Null when they weren't signed up. */
  was_answer: SignupAnswer | null
  was_placement: SignupPlacement | null
  /** The signup now, or null when they were taken off the raid. */
  answer: SignupAnswer | null
  placement: SignupPlacement | null
  /** The raid as it was, for a cancelled one. */
  instance: string | null
  title: string | null
  starts_at: string | null
}

type News = Pick<PlayerPing, 'kind' | 'was_answer' | 'was_placement' | 'answer' | 'placement'>

/** What happened, and whether it puts the player in, leaves them waiting or takes them out. */
export function pingNews(ping: News): { text: string; tone: 'new' | 'in' | 'wait' | 'out' } {
  if (ping.kind === 'raid') return { text: 'New raid', tone: 'new' }
  if (ping.kind === 'cancelled') return { text: 'Cancelled', tone: 'out' }
  if (ping.answer === null) return { text: "You're off the raid", tone: 'out' }
  if (ping.answer === 'absent') return { text: "Marked as can't make it", tone: 'out' }
  if (ping.placement !== ping.was_placement) {
    if (ping.placement === 'team') return { text: "You're in the team", tone: 'in' }
    if (ping.was_placement === null) return { text: 'Signed up, in the reserves', tone: 'wait' }
    return { text: 'Moved to the reserves', tone: 'wait' }
  }
  return ping.answer === 'maybe' ? { text: 'Marked as maybe', tone: 'wait' } : { text: 'Marked as coming', tone: 'in' }
}

const CHANGED_EVENT = 'tf-player-pings'

/** Counts the pings again, after something that may have marked some as seen. */
export function recountPings(): void {
  window.dispatchEvent(new Event(CHANGED_EVENT))
}

/** Marks everything up to `newest` as seen. A ping that changed after the page loaded stays new. */
export async function markPingsSeen(playerId: string, newest: string): Promise<void> {
  await supabase
    .from('player_pings')
    .update({ seen_at: new Date().toISOString() })
    .eq('player_id', playerId)
    .is('seen_at', null)
    .lte('changed_at', newest)
  recountPings()
}

/** How many pings the player hasn't seen. Counted again whenever `refresh` changes or they come back to the tab. */
export function useUnseenPings(playerId: string | undefined, refresh: unknown): number {
  const [found, setFound] = useState({ playerId, count: 0 })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const again = () => {
      if (!document.hidden) setTick((n) => n + 1)
    }
    window.addEventListener(CHANGED_EVENT, again)
    document.addEventListener('visibilitychange', again)
    return () => {
      window.removeEventListener(CHANGED_EVENT, again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [])

  useEffect(() => {
    if (!playerId) return
    let stale = false
    void supabase
      .from('player_pings')
      .select('id', { count: 'exact', head: true })
      .eq('player_id', playerId)
      .is('seen_at', null)
      .then(({ count }) => {
        if (!stale) setFound({ playerId, count: count ?? 0 })
      })
    return () => {
      stale = true
    }
  }, [playerId, refresh, tick])

  return found.playerId === playerId ? found.count : 0
}
