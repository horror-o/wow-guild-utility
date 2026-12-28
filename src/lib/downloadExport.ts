import { buildExport, exportFileName, exportFrom } from './exportData'
import type { AvailabilityRow } from './availability'
import { supabase } from './supabase'
import { GUILD_TIME_ZONE, localTimeToDate } from './time'
import { PLAYER_COLUMNS, type Character, type Player, type PlayerNote, type Raid, type RaidInstance, type RaidNote, type Signup, type SignupNote } from './types'

/**
 * Loads everything for the officer data download and saves it as a JSON file.
 * The database only hands officer notes and availability to people allowed to
 * see them, so the file never holds more than the person downloading can read.
 */
export async function downloadGuildData(exportedBy: string): Promise<string> {
  const now = new Date()
  const from = localTimeToDate(exportFrom(now), 0, 0, GUILD_TIME_ZONE).toISOString()
  const [players, characters, notes, availability, raids, instances] = await Promise.all([
    supabase.from('players').select(PLAYER_COLUMNS),
    supabase.from('characters').select('*'),
    supabase.from('player_notes').select('*'),
    supabase.from('availability').select('*'),
    supabase.from('raids').select('*').gte('starts_at', from).order('starts_at'),
    supabase.from('raid_instances').select('*'),
  ])
  const failed = [players, characters, notes, availability, raids, instances].find((r) => r.error)
  if (failed?.error) throw new Error(failed.error.message)

  const raidIds = ((raids.data ?? []) as Raid[]).map((r) => r.id)
  let signups: Signup[] = []
  let raidNotes: RaidNote[] = []
  let signupNotes: SignupNote[] = []
  if (raidIds.length > 0) {
    const [s, n] = await Promise.all([
      supabase.from('raid_signups').select('*').in('raid_id', raidIds),
      supabase.from('raid_notes').select('*').in('raid_id', raidIds),
    ])
    const missing = s.error ?? n.error
    if (missing) throw new Error(missing.message)
    signups = (s.data ?? []) as Signup[]
    raidNotes = (n.data ?? []) as RaidNote[]
  }
  if (signups.length > 0) {
    const n = await supabase.from('raid_signup_notes').select('*').in('signup_id', signups.map((s) => s.id))
    if (n.error) throw new Error(n.error.message)
    signupNotes = (n.data ?? []) as SignupNote[]
  }

  const data = buildExport({
    now,
    exportedBy,
    players: (players.data ?? []) as Player[],
    characters: (characters.data ?? []) as Character[],
    notes: (notes.data ?? []) as PlayerNote[],
    availability: (availability.data ?? []) as AvailabilityRow[],
    raids: (raids.data ?? []) as Raid[],
    signups,
    raidNotes,
    signupNotes,
    instances: (instances.data ?? []) as RaidInstance[],
  })

  const name = exportFileName(now)
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return name
}
