import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { addDays, localTimeToDate, type Day } from './time'
import type { AppRole, Character, Raid, RaidInstance, RaidPlaceholder, SignupWithCharacter } from './types'

export interface PlayerName {
  id: string
  display_name: string
  role: AppRole
}

export type CharacterName = Pick<Character, 'id' | 'owner_id' | 'name' | 'class'>

export interface RaidWeek {
  raids: Raid[]
  signups: SignupWithCharacter[]
  /** Places held for a class in the week's raids. */
  placeholders: RaidPlaceholder[]
  players: PlayerName[]
  /** Every character on the site, for choosing and naming raid leaders. */
  characters: CharacterName[]
  instances: RaidInstance[]
  loading: boolean
  error: string | null
  reload: () => Promise<void>
}

/** Raids starting in the week from `start` (viewer time), with their signups. Waits while `start` is null. */
export function useRaidWeek(start: Day | null): RaidWeek {
  const [raids, setRaids] = useState<Raid[]>([])
  const [signups, setSignups] = useState<SignupWithCharacter[]>([])
  const [placeholders, setPlaceholders] = useState<RaidPlaceholder[]>([])
  const [players, setPlayers] = useState<PlayerName[]>([])
  const [characters, setCharacters] = useState<CharacterName[]>([])
  const [instances, setInstances] = useState<RaidInstance[]>([])
  const [loadedFrom, setLoadedFrom] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const from = start ? localTimeToDate(start, 0, 0).toISOString() : ''
  const to = start ? localTimeToDate(addDays(start, 7), 0, 0).toISOString() : ''

  const reload = useCallback(async () => {
    if (!from) return
    const [r, p, c, i] = await Promise.all([
      supabase.from('raids').select('*').gte('starts_at', from).lt('starts_at', to).order('starts_at'),
      supabase.from('players').select('id, display_name, role').order('display_name'),
      supabase.from('characters').select('id, owner_id, name, class').order('name'),
      supabase.from('raid_instances').select('*').order('sort_order'),
    ])
    const loadedRaids = (r.data ?? []) as Raid[]
    let loadedSignups: SignupWithCharacter[] = []
    let loadedPlaceholders: RaidPlaceholder[] = []
    if (loadedRaids.length > 0) {
      const ids = loadedRaids.map((raid) => raid.id)
      const [s, ph] = await Promise.all([
        supabase.from('raid_signups').select('*, character:characters(*)').in('raid_id', ids),
        supabase.from('raid_placeholders').select('*').in('raid_id', ids).order('created_at'),
      ])
      loadedSignups = (s.data ?? []) as SignupWithCharacter[]
      // Before the placeholders table exists, raids still load without them.
      loadedPlaceholders = (ph.data ?? []) as RaidPlaceholder[]
      if (s.error) setError(s.error.message)
    }
    setError(r.error?.message ?? null)
    setRaids(loadedRaids)
    setSignups(loadedSignups)
    setPlaceholders(loadedPlaceholders)
    setPlayers((p.data ?? []) as PlayerName[])
    setCharacters((c.data ?? []) as CharacterName[])
    setInstances((i.data ?? []) as RaidInstance[])
    setLoadedFrom(from)
  }, [from, to])

  useEffect(() => {
    void reload()
  }, [reload])

  return { raids, signups, placeholders, players, characters, instances, loading: !from || loadedFrom !== from, error, reload }
}
