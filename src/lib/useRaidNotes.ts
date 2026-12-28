import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Raid, RaidNote } from './types'

/** Raid leaders' notes by raid id, loaded for the raids shown. Null until loaded, or when `allowed` is false. */
export function useRaidNotes(raids: Raid[], allowed: boolean) {
  const [notes, setNotes] = useState<Record<string, string> | null>(null)

  useEffect(() => {
    if (!allowed || raids.length === 0) return
    void supabase
      .from('raid_notes')
      .select('*')
      .in('raid_id', raids.map((r) => r.id))
      .then(({ data }) => {
        const loaded = Object.fromEntries(((data ?? []) as RaidNote[]).map((n) => [n.raid_id, n.note]))
        setNotes((known) => ({ ...known, ...loaded }))
      })
  }, [raids, allowed])

  const save = useCallback((raidId: string, note: string) => {
    setNotes((known) => ({ ...known, [raidId]: note }))
    return supabase.from('raid_notes').upsert({ raid_id: raidId, note })
  }, [])

  return { notes: allowed ? notes : null, save }
}
