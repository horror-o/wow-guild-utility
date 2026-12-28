// Row shapes for the tables in supabase/migrations. Keep in sync with the SQL.

export type AppRole = 'member' | 'raider' | 'raid_leader' | 'officer' | 'gm'
export type RaidRole = 'tank' | 'healer' | 'damage'

export interface Player {
  id: string
  display_name: string
  role: AppRole
  /** False for a player the officers added who hasn't signed in yet. */
  has_login: boolean
  created_at: string
}

/** The player columns anyone can read. Discord ids are kept back. */
export const PLAYER_COLUMNS = 'id, display_name, role, has_login, created_at'

/** The Discord username officers expect a waiting player to sign in with. GM and officers only. */
export interface WaitingPlayer {
  player_id: string
  discord_username: string | null
  added_by: string | null
  added_at: string
}

export interface Character {
  id: string
  owner_id: string
  name: string
  class: string
  spec: string | null
  /** The main role. */
  role: RaidRole
  /** Every role the player is happy to play on it, the main role included. */
  roles: RaidRole[]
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

export type SignupAnswer = 'coming' | 'maybe' | 'absent'
export type SignupPlacement = 'team' | 'reserve'

export interface RaidInstance {
  name: string
  size: number
  sort_order: number
}

export interface Raid {
  id: string
  instance: string
  title: string
  /** Shown to everyone. Leaders' own notes are RaidNotes. */
  notes: string
  starts_at: string
  size: number
  /** Tanks and healers wanted, or null for the usual mix. Damage fills the rest. */
  tanks: number | null
  healers: number | null
  /** The character leading the raid. Any character on the site can lead. */
  leader_character_id: string | null
  /** The person who owns the leading character. Set by the database. */
  leader_id: string | null
  /** The main tank's signup, picked by a leader. The other tanks are off tanks. */
  main_tank_id: string | null
  created_by: string | null
  created_at: string
}

/** Leaders' notes on a raid. Raid leaders, officers and the GM only. */
export interface RaidNote {
  raid_id: string
  note: string
}

/** Notes on a player in one raid, for the same people. */
export interface SignupNote {
  signup_id: string
  note: string
}

export interface Signup {
  id: string
  raid_id: string
  character_id: string
  player_id: string
  answer: SignupAnswer
  placement: SignupPlacement
  /** The role played in this raid, or null for the character's own. */
  role: RaidRole | null
  reserve_order: number
  created_at: string
}

/** A signup with its character, as loaded with `select('*, character:characters(*)')`. */
export interface SignupWithCharacter extends Signup {
  character: Character
}

/** A draft team the GM and officers put together ahead of time. */
export interface RaidPlan {
  id: string
  name: string
  size: number
  tanks: number | null
  healers: number | null
  leader_character_id: string | null
  notes: string
  created_by: string | null
  created_at: string
  updated_at: string
}

/** A place in a plan: a character, or a placeholder with a class and role. */
export interface RaidPlanSlot {
  id: string
  plan_id: string
  character_id: string | null
  class: string | null
  /** The role played in the plan, or null for the character's own. Always set for a placeholder. */
  role: RaidRole | null
  /** For a placeholder: who is filling the place, such as a pug. */
  name: string | null
  created_at: string
}

/** A place in a raid's team held for a class and role until a real player takes it. */
export interface RaidPlaceholder {
  id: string
  raid_id: string
  class: string
  role: RaidRole
  /** Someone pencilled in who hasn't signed up yet, or null for anyone of the class. */
  character_id: string | null
  /** Who is filling the place, typed by a leader, such as a pug. */
  name: string | null
  created_at: string
}
