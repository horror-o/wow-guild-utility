import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

/** Where leaders' notes are kept, and the column that says what each one is about. */
const KEY = { raid_notes: 'raid_id', raid_signup_notes: 'signup_id' } as const

/** Leaders' notes on `rows` by id: raids or signups. Null until loaded, or when `allowed` is false. */
export function useLeaderNotes(table: keyof typeof KEY, rows: { id: string }[], allowed: boolean) {
  const [notes, setNotes] = useState<Record<string, string> | null>(null)
  const key = KEY[table]

  useEffect(() => {
    if (!allowed || rows.length === 0) return
    void supabase
      .from(table)
      .select('*')
      .in(key, rows.map((r) => r.id))
      .then(({ data }) => {
        const loaded = Object.fromEntries(((data ?? []) as Record<string, string>[]).map((n) => [n[key], n.note]))
        setNotes((known) => ({ ...known, ...loaded }))
      })
  }, [table, key, rows, allowed])

  const save = useCallback(
    (id: string, note: string) => {
      setNotes((known) => ({ ...known, [id]: note }))
      return supabase.from(table).upsert({ [key]: id, note })
    },
    [table, key],
  )

  return { notes: allowed ? notes : null, save }
}
