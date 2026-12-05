import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Character, RaidPlan, RaidPlanSlot, WowClass } from './types'
import type { PlayerName } from './useRaidWeek'

export interface Plans {
  plans: RaidPlan[]
  slots: RaidPlanSlot[]
  characters: Character[]
  players: PlayerName[]
  classes: WowClass[]
  loading: boolean
  error: string | null
  reload: () => Promise<void>
}

/** Every raid plan, oldest first, with its places and every character to fill them. Waits until `enabled`. */
export function usePlans(enabled: boolean): Plans {
  const [state, setState] = useState<Omit<Plans, 'reload'>>({
    plans: [],
    slots: [],
    characters: [],
    players: [],
    classes: [],
    loading: true,
    error: null,
  })

  const reload = useCallback(async () => {
    if (!enabled) return
    const [plans, slots, characters, players, classes] = await Promise.all([
      supabase.from('raid_plans').select('*').order('created_at').order('id'),
      supabase.from('raid_plan_slots').select('*').order('created_at'),
      supabase.from('characters').select('*').order('name'),
      supabase.from('players').select('id, display_name, role').order('display_name'),
      supabase.from('wow_classes').select('*').order('sort_order'),
    ])
    setState({
      plans: (plans.data ?? []) as RaidPlan[],
      slots: (slots.data ?? []) as RaidPlanSlot[],
      characters: (characters.data ?? []) as Character[],
      players: (players.data ?? []) as PlayerName[],
      classes: (classes.data ?? []) as WowClass[],
      loading: false,
      error: plans.error?.message ?? slots.error?.message ?? characters.error?.message ?? null,
    })
  }, [enabled])

  useEffect(() => {
    void reload()
  }, [reload])

  return { ...state, reload }
}
