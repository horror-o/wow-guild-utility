import { RAID_ROLES, ROLE_WORDS, rolesOf } from './characters'
import { isOfficer } from './permissions'
import { dayKey, localToday, weekStart } from './time'
import type { AppRole, Character, Raid, RaidRole, SignupAnswer, SignupWithCharacter } from './types'
import { listed, withArticle } from './words'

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

/** How the roles stand on the sand table, from the boss back. */
export const TABLE_ORDER: RaidRole[] = ['tank', 'damage', 'healer']

/** The mix of roles a raid wants: what a leader set, or the usual one for its size. */
export function raidComposition(raid: Pick<Raid, 'size' | 'tanks' | 'healers'>): Record<RaidRole, number> {
  if (raid.tanks == null || raid.healers == null) return composition(raid.size)
  return { tank: raid.tanks, healer: raid.healers, damage: Math.max(0, raid.size - raid.tanks - raid.healers) }
}

/** One more or one fewer tank or healer, with damage taking up the difference. Null when it doesn't fit. */
export function stepComposition(
  want: Record<RaidRole, number>,
  role: 'tank' | 'healer',
  by: 1 | -1,
): { tanks: number; healers: number } | null {
  const next = { ...want, [role]: want[role] + by, damage: want.damage - by }
  if (next[role] < 0 || next.damage < 0) return null
  return { tanks: next.tank, healers: next.healer }
}

/** The role someone plays in a raid: what a leader set, or their character's own. */
export function playedRole(s: { role: RaidRole | null; character: Pick<Character, 'role'> }): RaidRole {
  return s.role ?? s.character.role
}

/** The roles a leader can switch someone to: the ones they picked, plus the one they play now. */
export function switchRoles(s: { role: RaidRole | null; character: Pick<Character, 'role' | 'roles'> }): RaidRole[] {
  const picked = rolesOf(s.character)
  const now = playedRole(s)
  return picked.includes(now) ? picked : [...picked, now]
}

export type TankDuty = 'main' | 'off'

/**
 * The main tank, while a leader's pick is in the team and tanking. Moved to
 * the reserves or switched to another role, they stop being it.
 */
export function mainTankOf(mainTankId: string | null | undefined, team: SignupWithCharacter[]): string | null {
  const found = team.find((s) => s.id === mainTankId)
  return found && playedRole(found) === 'tank' ? found.id : null
}

/** Main or off tank, once a main tank is picked. Nothing for other roles, or before then. */
export function tankDuty(s: SignupWithCharacter, mainTank: string | null): TankDuty | null {
  if (!mainTank || playedRole(s) !== 'tank') return null
  return s.id === mainTank ? 'main' : 'off'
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

export function teamSummary(
  size: number,
  team: SignupWithCharacter[],
  hasLeader: boolean,
  want: Record<RaidRole, number> = composition(size),
): TeamSummary {
  const have: Record<RaidRole, number> = { tank: 0, healer: 0, damage: 0 }
  for (const s of team) have[playedRole(s)] += 1
  let left = Math.max(0, size - team.length)
  const open: Record<RaidRole, number> = { tank: 0, healer: 0, damage: 0 }
  for (const role of RAID_ROLES) {
    open[role] = Math.min(left, Math.max(0, want[role] - have[role]))
    left -= open[role]
  }
  open.damage += left

  const issues: string[] = []
  if (!hasLeader) issues.push('No raid leader yet')
  const needs = RAID_ROLES.filter((role) => open[role] > 0).map((role) =>
    open[role] === 1 ? withArticle(ROLE_WORDS[role].noun) : `${open[role]} ${ROLE_WORDS[role].plural}`,
  )
  if (needs.length > 0) issues.push(`Needs ${listed(needs)}`)
  return { placed: team.length, size, have, want, open, issues }
}

/** The answers to "Are you coming?" */
export const ANSWER_LABEL: Record<SignupAnswer, string> = { coming: 'Coming', maybe: 'Maybe', absent: "Can't make it" }
/** The same answers as buttons, in order. */
export const ANSWERS = (['coming', 'maybe', 'absent'] as const).map((value) => ({ value, label: ANSWER_LABEL[value] }))

/**
 * The team, shown small under the raid's name. Empty when the raid has no team,
 * or when its title only says the raid again, such as "Hyjal" for Hyjal Summit.
 */
export function teamName(raid: Pick<Raid, 'instance' | 'title'>): string {
  const title = raid.title.trim()
  if (startsWithWords(raid.instance, title)) return ''
  if (startsWithWords(title, raid.instance)) return title.slice(raid.instance.length).replace(/^[\s:,-]+/, '')
  return title
}

/** True when `text` starts with `start` and the last word isn't cut short. */
function startsWithWords(text: string, start: string): boolean {
  return text.toLowerCase().startsWith(start.toLowerCase()) && !/^[a-z0-9]/i.test(text.slice(start.length))
}

/** The raid and its team on one line, such as "Barrow Deeps (Team A)". */
export function raidName(raid: Pick<Raid, 'instance' | 'title'>): string {
  const team = teamName(raid)
  return team ? `${raid.instance} (${team})` : raid.instance
}

/** The raids page address that opens `raid` in its week. */
export function raidPath(raid: Pick<Raid, 'id' | 'starts_at'>): string {
  return `/?week=${dayKey(weekStart(localToday(new Date(raid.starts_at))))}&raid=${raid.id}`
}

/** Reserves in the order leaders set, signup order to begin with. People who can't come are left out. */
export function reserveList(signups: SignupWithCharacter[]): SignupWithCharacter[] {
  return reserveRoll(signups).filter((s) => s.answer !== 'absent')
}

/** Everyone off the team in their order, those who can't make it included: they keep their place for when they can. */
export function reserveRoll(signups: SignupWithCharacter[]): SignupWithCharacter[] {
  return signups
    .filter((s) => s.placement === 'reserve')
    .sort((a, b) => a.reserve_order - b.reserve_order || a.created_at.localeCompare(b.created_at))
}

/** The first reserve who plays `role`, for an open place. */
export function firstReserveFor(role: RaidRole, reserves: SignupWithCharacter[]): SignupWithCharacter | undefined {
  return reserves.find((s) => playedRole(s) === role && s.answer === 'coming')
    ?? reserves.find((s) => playedRole(s) === role)
}

/** The first reserve who also plays `role` and could switch to it, when nobody plays it now. */
export function firstReserveWhoCould(role: RaidRole, reserves: SignupWithCharacter[]): SignupWithCharacter | undefined {
  const could = (s: SignupWithCharacter) => playedRole(s) !== role && rolesOf(s.character).includes(role)
  return reserves.find((s) => could(s) && s.answer === 'coming') ?? reserves.find(could)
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
  /** The first and last row of each role, for the painted labels. */
  bands: Partial<Record<RaidRole, [number, number]>>
}

/** How the table is dressed for a raid. */
export type Scene = 'hyjal' | 'barrow' | 'onyxia'

/** A 10 is laid out in the Barrow Deeps, a 20 on the slopes of Hyjal and a 40 in Onyxia's Lair. Other sizes get the plain table. */
export function sceneFor(size: number | undefined): Scene | undefined {
  if (size === 10) return 'barrow'
  if (size === 20) return 'hyjal'
  if (size === 40) return 'onyxia'
  return undefined
}

/** Where the first and last rows sit on the table. */
const FRONT = 30
const BACK = 89
/** A crowded team also uses the ground by the shore and the near edge. */
const FRONT_CROWDED = 24
const BACK_CROWDED = 93
/** Rows closer than this count as crowded. */
const MIN_ROW = 12
/** The gap between roles, in rows. */
const ROLE_GAP = 1.6
const ROLE_GAP_CROWDED = 1.25
/** How far a front row pin straight below the boss stands back, so its name clears the ripples. */
const BELOW_BOSS = 4

/**
 * How many people stand in one row. A bigger team stands in wider rows, so
 * every team fits the same table.
 */
export function rowWidth(size: number, narrow: boolean): number {
  if (narrow) return size > 20 ? 6 : size > 10 ? 4 : 3
  return size > 20 ? 7 : 6
}

/**
 * Lays the team out on the table: tanks nearest the boss, healers at the back.
 * Rows hold at most `perRow` people, spread across the middle and curved so
 * the ends lean towards the boss. Rows of the same width are staggered so
 * nobody stands right behind someone else. Every team gets the same table,
 * so a big one stands closer together.
 */
export function formation(
  team: SignupWithCharacter[],
  open: Record<RaidRole, number>,
  perRow: number,
  mainTank: string | null = null,
): Formation {
  const groups: { role: RaidRole; rows: (SignupWithCharacter | null)[][] }[] = []
  for (const role of TABLE_ORDER) {
    const people = team
      .filter((s) => playedRole(s) === role)
      .sort((a, b) => a.character.class.localeCompare(b.character.class) || a.character.name.localeCompare(b.character.name))
    // The main tank stands in the middle of the front row, facing the boss.
    const main = people.findIndex((s) => s.id === mainTank)
    if (main >= 0) {
      const all = people.length + open[role]
      const front = Math.round(all / Math.ceil(all / perRow))
      people.splice(Math.min(Math.floor((front - 1) / 2), people.length - 1), 0, ...people.splice(main, 1))
    }
    const slots: (SignupWithCharacter | null)[] = [...people, ...Array<null>(open[role]).fill(null)]
    if (slots.length === 0) continue
    const count = Math.ceil(slots.length / perRow)
    const rows = Array.from({ length: count }, (_, r) =>
      slots.slice(Math.round((r * slots.length) / count), Math.round(((r + 1) * slots.length) / count)),
    )
    groups.push({ role, rows })
  }

  const extra = groups.reduce((n, g) => n + g.rows.length - 1, 0)
  const gaps = Math.max(0, groups.length - 1)
  const crowded = extra + gaps * ROLE_GAP > 0 && (BACK - FRONT) / (extra + gaps * ROLE_GAP) < MIN_ROW
  const [front, back, gap] = crowded ? [FRONT_CROWDED, BACK_CROWDED, ROLE_GAP_CROWDED] : [FRONT, BACK, ROLE_GAP]
  const units = extra + gaps * gap
  const pitch = units > 0 ? (back - front) / units : 0

  const pins: Pin[] = []
  const bands: Formation['bands'] = {}
  let y = units > 0 ? front : (front + back) / 2
  groups.forEach(({ role, rows }, g) => {
    if (g > 0) y += pitch * gap
    const first = y
    const widest = Math.max(...rows.map((row) => row.length))
    const staggered = rows.some((row, r) => r > 0 && row.length === rows[r - 1].length)
    // Narrow rows (phones, up to 4 a row) spread out as far as the table allows. Wide rows keep a set step.
    const most = perRow <= 4 ? 32 : widest <= 3 ? 24 : 18
    const step = widest > 1 ? Math.min(most, 76 / (widest - (staggered ? 0.5 : 1))) : 0
    let run = 0
    rows.forEach((row, r) => {
      if (r > 0) y += pitch
      // Rows of different widths fall between each other on their own. A run of equal rows swings left and right.
      run = r > 0 && row.length === rows[r - 1].length ? run + 1 : 0
      const inRun = run > 0 || row.length === rows[r + 1]?.length
      const shift = inRun ? (run % 2 === 0 ? -step / 4 : step / 4) : 0
      row.forEach((slot, i) => {
        const x = 50 + shift + (i - (row.length - 1) / 2) * step
        // A crowded table curves less, so its rows still read as rows.
        const lean = (crowded ? 3 : 6) * ((x - 50) / 38) ** 2
        const underBoss = g === 0 && r === 0 && Math.abs(x - 50) < 8 ? BELOW_BOSS : 0
        const spot = { x: round(x), y: round(y - lean + underBoss) }
        pins.push(
          slot
            ? { kind: 'player', role, signup: slot, ...spot }
            : { kind: 'open', role, key: `${role}-${r}-${i}`, ...spot },
        )
      })
    })
    bands[role] = [round(first), round(y)]
  })
  return { boss: { x: 50, y: 9 }, pins, bands }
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
