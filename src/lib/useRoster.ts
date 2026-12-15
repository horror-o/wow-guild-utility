import { useCallback, useEffect, useState } from 'react'
import { activityById, hiddenIds, type ActivityRow } from './activity'
import { canViewNotes, canViewRoster, isOfficer } from './permissions'
import { supabase } from './supabase'
import { PLAYER_COLUMNS, type AppRole, type Character, type Player, type PlayerNote, type WaitingPlayer } from './types'

export interface Roster {
  players: Player[]
  characters: Character[]
  /** Characters that have dropped off the roster for not raiding. */
  hidden: Set<string>
  /** Officer notes by player. Only the GM and officers get these and `waiting`. */
  notes: Record<string, string>
  /** The Discord usernames that will link players who haven't signed in yet. */
  waiting: Record<string, WaitingPlayer>
  loaded: boolean
}

const EMPTY: Roster = { players: [], characters: [], hidden: new Set(), notes: {}, waiting: {}, loaded: false }

async function fetchRoster(role: AppRole | undefined): Promise<Roster> {
  // Characters hidden for 6 months are deleted when an officer opens the roster.
  if (isOfficer(role)) await supabase.rpc('prune_inactive_characters')
  const officerOnly = canViewNotes(role)
  const [players, characters, activity, notes, waiting] = await Promise.all([
    supabase.from('players').select(PLAYER_COLUMNS).order('display_name'),
    supabase.from('characters').select('*'),
    supabase.rpc('character_activity'),
    officerOnly ? supabase.from('player_notes').select('*') : null,
    officerOnly ? supabase.from('waiting_players').select('*') : null,
  ])
  return {
    players: ((players.data ?? []) as Player[]).sort((a, b) => a.display_name.localeCompare(b.display_name)),
    characters: (characters.data ?? []) as Character[],
    hidden: hiddenIds(activityById((activity.data ?? []) as ActivityRow[]), new Date()),
    notes: Object.fromEntries(((notes?.data ?? []) as PlayerNote[]).map((n) => [n.player_id, n.note])),
    waiting: Object.fromEntries(((waiting?.data ?? []) as WaitingPlayer[]).map((w) => [w.player_id, w])),
    loaded: true,
  }
}

/** The roster as someone of `role` may see it. Call `reload` after a change. */
export function useRoster(role: AppRole | undefined) {
  const [roster, setRoster] = useState(EMPTY)

  useEffect(() => {
    if (!canViewRoster(role)) return
    let stale = false
    void fetchRoster(role).then((next) => {
      if (!stale) setRoster(next)
    })
    return () => {
      stale = true
    }
  }, [role])

  const reload = useCallback(async () => setRoster(await fetchRoster(role)), [role])
  /** Shows a saved note without loading everything again. */
  const showNote = useCallback(
    (playerId: string, note: string) => setRoster((r) => ({ ...r, notes: { ...r.notes, [playerId]: note } })),
    [],
  )
  return { ...roster, reload, showNote }
}
