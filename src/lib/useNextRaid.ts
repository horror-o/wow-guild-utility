import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { RAID_LENGTH_MS } from './time'

/**
 * When the next raid that hasn't finished starts: undefined until it is
 * known, null when nothing is booked.
 */
export function useNextRaidStart(enabled: boolean): Date | null | undefined {
  const [start, setStart] = useState<Date | null | undefined>(undefined)

  useEffect(() => {
    if (!enabled) return
    const since = new Date(Date.now() - RAID_LENGTH_MS).toISOString()
    void supabase
      .from('raids')
      .select('starts_at')
      .gt('starts_at', since)
      .order('starts_at')
      .limit(1)
      .then(({ data }) => {
        const first = (data as { starts_at: string }[] | null)?.[0]
        setStart(first ? new Date(first.starts_at) : null)
      })
  }, [enabled])

  return start
}
