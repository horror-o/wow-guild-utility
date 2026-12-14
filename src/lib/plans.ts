import { RAID_ROLES, rolesOf } from './characters'
import { classRoles, teamSummary, type TeamSummary } from './raids'
import type { Character, RaidPlan, RaidPlanSlot, RaidRole, SignupWithCharacter } from './types'

/** The raid sizes a plan can be. */
export const PLAN_SIZES = [10, 20, 40] as const

/**
 * The places in a plan as team entries, so the sand table and the role counts
 * work on them as they do on a raid. A placeholder has no owner and is named
 * after its class. Places whose character has gone are left out.
 */
export function planTeam(slots: RaidPlanSlot[], characters: Map<string, Character>): SignupWithCharacter[] {
  const team: SignupWithCharacter[] = []
  for (const slot of slots) {
    const character = slot.character_id ? characters.get(slot.character_id) : placeholder(slot)
    if (!character) continue
    team.push({
      id: slot.id,
      raid_id: slot.plan_id,
      character_id: slot.character_id ?? '',
      player_id: character.owner_id,
      answer: 'coming',
      placement: 'team',
      role: slot.role,
      reserve_order: 0,
      created_at: slot.created_at,
      character,
    })
  }
  return team
}

function placeholder(slot: RaidPlanSlot): Character | undefined {
  if (!slot.class) return undefined
  return {
    id: '',
    owner_id: '',
    name: slot.class,
    class: slot.class,
    spec: null,
    role: slot.role ?? 'damage',
    roles: classRoles(slot.class),
    level: 60,
    is_main: false,
    ready_for_raids: false,
    created_at: slot.created_at,
  }
}

export function isPlaceholder(entry: Pick<SignupWithCharacter, 'character_id'>): boolean {
  return entry.character_id === ''
}

/** What the plan still needs, plus anyone who is in it on two characters. */
export function planSummary(
  plan: Pick<RaidPlan, 'size' | 'leader_character_id'>,
  team: SignupWithCharacter[],
  want: Record<RaidRole, number>,
  playerName: (id: string) => string,
): TeamSummary {
  const hasLeader = team.some((s) => s.character_id === plan.leader_character_id)
  const summary = teamSummary(plan.size, team, hasLeader, want)
  const seen = new Map<string, number>()
  for (const s of team) if (s.player_id) seen.set(s.player_id, (seen.get(s.player_id) ?? 0) + 1)
  for (const [id, count] of seen) if (count > 1) summary.issues.push(`${playerName(id)} is in twice`)
  return summary
}

export interface Candidates {
  /** Characters whose main role is the one wanted. */
  plays: Character[]
  /** Characters who also play it. */
  could: Character[]
}

/**
 * Who could take a place in the plan, for one role or any. Leaves out anyone
 * already in it, on any of their characters. Raid ready mains come first.
 */
export function candidates(characters: Character[], team: SignupWithCharacter[], role: RaidRole | null): Candidates {
  const taken = new Set(team.map((s) => s.player_id).filter(Boolean))
  const free = characters
    .filter((c) => !taken.has(c.owner_id))
    .sort(
      (a, b) =>
        Number(b.ready_for_raids) - Number(a.ready_for_raids) ||
        Number(b.is_main) - Number(a.is_main) ||
        a.name.localeCompare(b.name),
    )
  if (!role) return { plays: free, could: [] }
  return {
    plays: free.filter((c) => c.role === role),
    could: free.filter((c) => c.role !== role && rolesOf(c).includes(role)),
  }
}

/** The classes that can fill a role, in the order given. */
export function classesFor(role: RaidRole, classNames: string[]): string[] {
  return classNames.filter((name) => classRoles(name).includes(role))
}

/**
 * The role a new placeholder of a class plays: the first open role it can
 * fill, tanks first, or else damage if it can, or else what it can.
 */
export function placeholderRole(className: string, open: Record<RaidRole, number>): RaidRole {
  const can = classRoles(className)
  const needed = RAID_ROLES.map((r) => r.value).find((role) => open[role] > 0 && can.includes(role))
  return needed ?? (can.includes('damage') ? 'damage' : can[0] ?? 'damage')
}

/** The role to store on a place: empty when it is the character's own. */
export function storedRole(character: Pick<Character, 'role'>, role: RaidRole): RaidRole | null {
  return role === character.role ? null : role
}

/** The plan changed most recently, or undefined when there are none. */
export function lastChanged<P extends Pick<RaidPlan, 'updated_at'>>(plans: P[]): P | undefined {
  return plans.reduce<P | undefined>((best, p) => (!best || p.updated_at > best.updated_at ? p : best), undefined)
}

/** A name for a copy of a plan that fits the 40 letter limit. */
export function copyName(name: string): string {
  const suffix = ' copy'
  return name.slice(0, 40 - suffix.length) + suffix
}
