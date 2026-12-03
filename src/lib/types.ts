// Row shapes for the tables in supabase/migrations. Keep in sync with the SQL.

export type AppRole = 'member' | 'raid_leader' | 'officer' | 'gm'
export type RaidRole = 'tank' | 'healer' | 'damage'

export interface Player {
  id: string
  discord_id: string | null
  display_name: string
  avatar_url: string | null
  role: AppRole
  timezone: string
  created_at: string
}

export interface Character {
  id: string
  owner_id: string
  name: string
  class: string
  spec: string | null
  role: RaidRole
  level: number
  is_main: boolean
  ready_for_raids: boolean
  created_at: string
}

export interface WowClass {
  name: string
  sort_order: number
}

export interface PlayerNote {
  player_id: string
  note: string
  updated_by: string | null
  updated_at: string
}
