import { composition } from './raids'
import { sortCharacters } from './characters'
import { formatClock } from './time'
import type { Character, RaidRole } from './types'

// A normal raid week, in half hour slots of Adelaide time. Slots count from
// midnight at the start of the day, and run past the next midnight so a late
// raid stays on the evening it started. Matches public.availability.

export type Level = 'free' | 'maybe'

export interface AvailabilityRow {
  player_id: string
  weekday: number
  slot: number
  level: Level
  updated_at: string
}

/** Noon. */
export const FIRST_SLOT = 24
/** Half past one in the morning, the last slot ending at 2 am. */
export const LAST_SLOT = 51
export const SLOTS: number[] = Array.from({ length: LAST_SLOT - FIRST_SLOT + 1 }, (_, i) => FIRST_SLOT + i)

/** Raid weeks run Thursday to Wednesday. 0 is Sunday. */
export const WEEK_ORDER = [4, 5, 6, 0, 1, 2, 3]
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function slotKey(weekday: number, slot: number): string {
  return `${weekday}:${slot}`
}

/** One player's week: slot key to level. Missing slots are not free. */
export type Week = Map<string, Level>

export function weekFromRows(rows: Pick<AvailabilityRow, 'weekday' | 'slot' | 'level'>[]): Week {
  return new Map(rows.map((r) => [slotKey(r.weekday, r.slot), r.level]))
}

export function weekToRows(week: Week): { weekday: number; slot: number; level: Level }[] {
  return [...week].map(([key, level]) => {
    const [weekday, slot] = key.split(':').map(Number)
    return { weekday, slot, level }
  })
}

/** "6 pm", for the hour marks down the side. */
export function slotLabel(slot: number): string {
  const h = Math.floor(slot / 2) % 24
  return `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
}

/** "6:30 pm" */
export function slotClock(slot: number): string {
  return formatClock(Math.floor(slot / 2) % 24, (slot % 2) * 30)
}

/** "8 pm" or "8:30 pm" */
function shortClock(slot: number): string {
  return slot % 2 === 0 ? slotLabel(slot) : slotClock(slot)
}

/** "Thursday 8 pm to 11 pm" for `length` slots from `slot`. */
export function windowLabel(weekday: number, slot: number, length: number): string {
  return `${DAY_LONG[weekday]} ${shortClock(slot)} to ${shortClock(slot + length)}`
}

// Who is free -------------------------------------------------------------------

export interface Person {
  id: string
  name: string
  /** The main, or their first character. Null if they haven't added one. */
  main: Character | null
  /** Every role their characters can fill. */
  roles: Set<RaidRole>
}

export function buildPeople(
  players: { id: string; display_name: string }[],
  characters: Character[],
): Person[] {
  return players.map((p) => {
    const owned = sortCharacters(characters.filter((c) => c.owner_id === p.id))
    return {
      id: p.id,
      name: p.display_name,
      main: owned[0] ?? null,
      roles: new Set(owned.map((c) => c.role)),
    }
  })
}

/** Everyone's weeks, by slot key, then player. */
export type GuildWeek = Map<string, Map<string, Level>>

export function guildWeek(rows: Pick<AvailabilityRow, 'player_id' | 'weekday' | 'slot' | 'level'>[]): GuildWeek {
  const index: GuildWeek = new Map()
  for (const r of rows) {
    const key = slotKey(r.weekday, r.slot)
    const slot = index.get(key) ?? new Map<string, Level>()
    slot.set(r.player_id, r.level)
    index.set(key, slot)
  }
  return index
}

export interface Crowd {
  free: Person[]
  maybe: Person[]
}

/** Who is free for every slot of a window, and who is only free if needed for some of it. */
export function crowd(index: GuildWeek, people: Person[], weekday: number, slot: number, length = 1): Crowd {
  const free: Person[] = []
  const maybe: Person[] = []
  for (const person of people) {
    let worst: Level | null = 'free'
    for (let s = slot; s < slot + length && worst; s++) {
      const level = index.get(slotKey(weekday, s))?.get(person.id) ?? null
      if (level === null) worst = null
      else if (level === 'maybe') worst = 'maybe'
    }
    if (worst === 'free') free.push(person)
    else if (worst === 'maybe') maybe.push(person)
  }
  return { free, maybe }
}

/**
 * Whether these people can make a team of this size, each playing one role one
 * of their characters can fill. Checks every group of roles has enough people
 * who play at least one of them, which is all a full match needs.
 */
export function canFill(people: Person[], size: number): boolean {
  const want = composition(size)
  const roles: RaidRole[] = ['tank', 'healer', 'damage']
  for (let mask = 1; mask < 8; mask++) {
    const group = roles.filter((_, i) => mask & (1 << i))
    const needed = group.reduce((n, r) => n + want[r], 0)
    const able = people.filter((p) => group.some((r) => p.roles.has(r))).length
    if (able < needed) return false
  }
  return true
}

/** How many of these people can fill each role, alts included. */
export function roleCounts(people: Person[]): Record<RaidRole, number> {
  const counts: Record<RaidRole, number> = { tank: 0, healer: 0, damage: 0 }
  for (const p of people) for (const r of p.roles) counts[r] += 1
  return counts
}

export interface Start {
  weekday: number
  slot: number
  length: number
  free: Person[]
  maybe: Person[]
  /** A full team from people who are free the whole time. */
  team: boolean
  /** A full team once people who are free if needed are asked too. */
  teamIfNeeded: boolean
}

/**
 * The best times to start a raid of `length` slots: a full team first, then
 * the most people free the whole time. Overlapping times on the same day are
 * left out so the list shows different evenings.
 */
export function bestStarts(index: GuildWeek, people: Person[], size: number, length: number, limit = 5): Start[] {
  const candidates: Start[] = []
  for (const weekday of WEEK_ORDER) {
    for (let slot = FIRST_SLOT; slot + length - 1 <= LAST_SLOT; slot++) {
      const { free, maybe } = crowd(index, people, weekday, slot, length)
      if (free.length === 0) continue
      candidates.push({
        weekday,
        slot,
        length,
        free,
        maybe,
        team: canFill(free, size),
        teamIfNeeded: canFill([...free, ...maybe], size),
      })
    }
  }
  candidates.sort(
    (a, b) =>
      Number(b.team) - Number(a.team) ||
      Number(b.teamIfNeeded) - Number(a.teamIfNeeded) ||
      b.free.length - a.free.length ||
      b.maybe.length - a.maybe.length,
  )
  const picked: Start[] = []
  for (const c of candidates) {
    if (picked.length >= limit) break
    const overlaps = picked.some(
      (p) => p.weekday === c.weekday && c.slot < p.slot + p.length && p.slot < c.slot + c.length,
    )
    if (!overlaps) picked.push(c)
  }
  return picked
}
