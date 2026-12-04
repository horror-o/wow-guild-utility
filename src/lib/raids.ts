import { isOfficer } from './permissions'
import type { AppRole, Character, RaidRole, SignupWithCharacter } from './types'

/** How many of each role a full team wants, by raid size. */
export function composition(size: number): Record<RaidRole, number> {
  if (size <= 10) {
    const tank = 2
    const healer = Math.max(1, Math.round(size * 0.3))
    return { tank, healer, damage: size - tank - healer }
  }
  if (size <= 20) return { tank: 3, healer: 5, damage: size - 8 }
  const tank = Math.max(3, Math.round(size / 8))
  const healer = Math.round(size / 4)
  return { tank, healer, damage: size - tank - healer }
}

export const ROLE_ORDER: RaidRole[] = ['tank', 'damage', 'healer']

const ROLE_NOUNS: Record<RaidRole, [string, string]> = {
  tank: ['a tank', 'tanks'],
  healer: ['a healer', 'healers'],
  damage: ['a damage dealer', 'damage dealers'],
}

export interface TeamSummary {
  placed: number
  size: number
  have: Record<RaidRole, number>
  want: Record<RaidRole, number>
  /** Open places by role, never more in total than the places left. */
  open: Record<RaidRole, number>
  issues: string[]
}

export function teamSummary(size: number, team: SignupWithCharacter[], hasLeader: boolean): TeamSummary {
  const want = composition(size)
  const have: Record<RaidRole, number> = { tank: 0, healer: 0, damage: 0 }
  for (const s of team) have[s.character.role] += 1
  let left = Math.max(0, size - team.length)
  const open: Record<RaidRole, number> = { tank: 0, healer: 0, damage: 0 }
  for (const role of ['tank', 'healer', 'damage'] as RaidRole[]) {
    open[role] = Math.min(left, Math.max(0, want[role] - have[role]))
    left -= open[role]
  }
  open.damage += left

  const issues: string[] = []
  if (!hasLeader) issues.push('No raid leader yet')
  for (const role of ['tank', 'healer', 'damage'] as RaidRole[]) {
    const n = open[role]
    if (n === 1) issues.push(`Needs ${ROLE_NOUNS[role][0]}`)
    else if (n > 1) issues.push(`Needs ${n} ${ROLE_NOUNS[role][1]}`)
  }
  return { placed: team.length, size, have, want, open, issues }
}

/** Reserves in the order leaders set, signup order to begin with. People who can't come are left out. */
export function reserveList(signups: SignupWithCharacter[]): SignupWithCharacter[] {
  return signups
    .filter((s) => s.placement === 'reserve' && s.answer !== 'absent')
    .sort((a, b) => a.reserve_order - b.reserve_order || a.created_at.localeCompare(b.created_at))
}

/** The first reserve who plays `role`, for an open place. */
export function firstReserveFor(role: RaidRole, reserves: SignupWithCharacter[]): SignupWithCharacter | undefined {
  return reserves.find((s) => s.character.role === role && s.answer === 'coming')
    ?? reserves.find((s) => s.character.role === role)
}

// The sand table ----------------------------------------------------------------

export interface Spot {
  x: number
  y: number
}

export type Pin =
  | ({ kind: 'player'; role: RaidRole; signup: SignupWithCharacter } & Spot)
  | ({ kind: 'open'; role: RaidRole; key: string } & Spot)

export function pinKey(pin: Pin): string {
  return pin.kind === 'player' ? pin.signup.id : pin.key
}

export interface Formation {
  boss: Spot
  pins: Pin[]
}

/** Each role's band down the table, in percent: tanks nearest the boss, healers at the back. */
const BANDS: Record<RaidRole, [number, number]> = {
  tank: [25, 31],
  damage: [48, 64],
  healer: [82, 92],
}

/**
 * Lays the team out on the table. Rows hold at most `perRow` people, spread
 * across the middle of the table and curved so the ends lean towards the boss.
 * Positions are percentages of the table.
 */
export function formation(
  team: SignupWithCharacter[],
  open: Record<RaidRole, number>,
  perRow: number,
): Formation {
  const pins: Pin[] = []
  for (const role of ROLE_ORDER) {
    const people = team
      .filter((s) => s.character.role === role)
      .sort((a, b) => a.character.class.localeCompare(b.character.class) || a.character.name.localeCompare(b.character.name))
    const slots: (SignupWithCharacter | null)[] = [...people, ...Array<null>(open[role]).fill(null)]
    if (slots.length === 0) continue
    const rows = Math.ceil(slots.length / perRow)
    const [top, bottom] = BANDS[role]
    for (let r = 0; r < rows; r++) {
      const row = slots.slice(Math.round((r * slots.length) / rows), Math.round(((r + 1) * slots.length) / rows))
      const y = rows === 1 ? (top + bottom) / 2 + 2 : top + ((bottom - top) * r) / (rows - 1)
      const step = row.length > 1 ? Math.min(row.length <= 3 ? (perRow <= 3 ? 32 : 24) : 18, 76 / (row.length - 1)) : 0
      row.forEach((slot, i) => {
        const x = 50 + (i - (row.length - 1) / 2) * step
        const lean = 6 * ((x - 50) / 38) ** 2
        const spot = { x: round(x), y: round(y - lean) }
        pins.push(
          slot
            ? { kind: 'player', role, signup: slot, ...spot }
            : { kind: 'open', role, key: `${role}-${r}-${i}`, ...spot },
        )
      })
    }
  }
  return { boss: { x: 50, y: 9 }, pins }
}

function round(n: number): number {
  return Math.round(n * 10) / 10
}

export interface LeaderGroup<C> {
  label: string
  characters: C[]
}

/**
 * Every character can lead a raid. The GM's and officers' characters come
 * first, then everyone else's, each by name.
 */
export function leaderChoices<C extends Pick<Character, 'owner_id' | 'name'>>(
  characters: C[],
  players: { id: string; role: AppRole }[],
): LeaderGroup<C>[] {
  const roles = new Map(players.map((p) => [p.id, p.role]))
  const byName = [...characters].sort((a, b) => a.name.localeCompare(b.name))
  const officer = (c: C) => isOfficer(roles.get(c.owner_id))
  return [
    { label: 'GM and officers', characters: byName.filter(officer) },
    { label: 'Everyone else', characters: byName.filter((c) => !officer(c)) },
  ].filter((g) => g.characters.length > 0)
}
