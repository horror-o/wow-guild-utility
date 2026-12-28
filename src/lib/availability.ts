import { composition } from './raids'
import { RAID_ROLES, rolesOf, sortCharacters } from './characters'
import { GUILD_TIME_ZONE, addDays, formatClock, localParts, localTimeToDate, weekStart, weekdayOf, type Day } from './time'
import type { Character, RaidRole } from './types'

// A normal raid week, in half hour slots. A slot counts half hours from
// midnight at the start of its day, and can run past the next midnight so a
// late raid stays on the evening it started. Matches public.availability,
// where each slot keeps the time zone it was entered in.

export type Level = 'free' | 'maybe'

/** 0 is every week. 1 is Week A and 2 is Week B, for players whose weeks alternate. */
export type CycleWeek = 0 | 1 | 2

export interface AvailabilityRow {
  player_id: string
  cycle_week: CycleWeek
  weekday: number
  slot: number
  level: Level
  time_zone: string
  updated_at: string
}

/** The guild's raid hours start at 9 am Adelaide time. */
const FIRST_SLOT = 18
/** And end at 2 am, this being the half hour from 1:30. */
const LAST_SLOT = 51
const DAY = 48
const WEEK = 7 * DAY

/** The slots from `first` to `last`. */
export function slotRange(first = FIRST_SLOT, last = LAST_SLOT): number[] {
  return Array.from({ length: last - first + 1 }, (_, i) => first + i)
}

export const SLOTS = slotRange()

export interface GridHours {
  first: number
  last: number
  /** Where each column's day begins. Anything earlier belongs to the evening before. */
  dayStart: number
}

/**
 * The guild's raid hours, 9 am to 2 am in Adelaide, moved into another zone
 * and widened to whole hours. A Perth player gets 6 am to midnight. Daylight
 * saving is taken from the week starting on `week`.
 */
export function gridHours(zone: string, week: Day): GridHours {
  const start = localTimeToDate(week, FIRST_SLOT / 2, 0, GUILD_TIME_ZONE)
  const end = localTimeToDate(week, (LAST_SLOT + 1) / 2, 0, GUILD_TIME_ZONE)
  const p = localParts(start, zone)
  const startMin = p.h * 60 + p.mi
  const endMin = startMin + (end.getTime() - start.getTime()) / 60000
  const first = Math.floor(startMin / 60) * 2
  const last = Math.ceil(endMin / 60) * 2 - 1
  const dayStart = (last + 1) % DAY
  return first < dayStart ? { first: first + DAY, last: last + DAY, dayStart } : { first, last, dayStart }
}

// Two week schedules ----------------------------------------------------------------

export const CYCLE_NAME: Record<1 | 2, string> = { 1: 'Week A', 2: 'Week B' }

/** Week A is the raid week from Wednesday 9 December 2026, and every second week after. */
const WEEK_A: Day = { y: 2026, m: 12, d: 9 }

/** 1 if the raid week holding `day` is a Week A, 2 if it is a Week B. */
export function cycleWeekOf(day: Day): 1 | 2 {
  const start = weekStart(day)
  const days = (Date.UTC(start.y, start.m - 1, start.d) - Date.UTC(WEEK_A.y, WEEK_A.m - 1, WEEK_A.d)) / 86_400_000
  return Math.round(days / 7) % 2 === 0 ? 1 : 2
}

/** The raid week starting on `start` and the one after, as Week A and Week B. */
export function cycleStarts(start: Day): Record<1 | 2, Day> {
  const next = addDays(start, 7)
  return cycleWeekOf(start) === 1 ? { 1: start, 2: next } : { 1: next, 2: start }
}

/** True if any of these rows belong to a Week A or Week B. */
export function alternates(rows: { cycle_week?: number | null }[]): boolean {
  return rows.some((r) => r.cycle_week === 1 || r.cycle_week === 2)
}

/** The rows that count in Week A or Week B: that week's, and every week rows. */
function rowsForCycle<T extends { cycle_week?: number | null }>(rows: T[], cycle: 1 | 2): T[] {
  return rows.filter((r) => !r.cycle_week || r.cycle_week === cycle)
}

/** The rows that count in the raid week starting on `start`, moved into `zone`. */
export function rowsForWeek<T extends SlotIn & { player_id: string; time_zone?: string | null; cycle_week?: number | null }>(
  rows: T[],
  zone: string,
  start: Day,
): T[] {
  return rowsIn(rowsForCycle(rows, cycleWeekOf(start)), zone, start)
}

/** Raid weeks run Wednesday to Tuesday. 0 is Sunday. */
export const WEEK_ORDER = [3, 4, 5, 6, 0, 1, 2]
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/**
 * A half hour of the week, counted from midnight starting Sunday. A slot past
 * midnight and the same time early next morning share a key, so windows run on
 * across days.
 */
export function slotKey(weekday: number, slot: number): number {
  return (((weekday * DAY + slot) % WEEK) + WEEK) % WEEK
}

/** The day and slot of a key, with early mornings on the evening before. */
export function fromKey(key: number, dayStart = (LAST_SLOT + 1) % DAY): { weekday: number; slot: number } {
  const weekday = Math.floor(key / DAY)
  const slot = key % DAY
  return slot < dayStart ? { weekday: (weekday + 6) % 7, slot: slot + DAY } : { weekday, slot }
}

/** A stretch of a raid week, `length` slots from `slot`. */
export interface WeekWindow {
  weekday: number
  slot: number
  length: number
  /** The raid week it falls in. Left out for a time in every week. */
  week?: Day
}

/** One player's week: slot key to level. Missing slots are not free. */
export type Week = Map<number, Level>

export function weekFromRows(rows: Pick<AvailabilityRow, 'weekday' | 'slot' | 'level'>[]): Week {
  return new Map(rows.map((r) => [slotKey(r.weekday, r.slot), r.level]))
}

export function weekToRows(week: Week): { weekday: number; slot: number; level: Level }[] {
  return [...week].map(([key, level]) => ({ weekday: Math.floor(key / DAY), slot: key % DAY, level }))
}

// Time zones ----------------------------------------------------------------------

export interface SlotIn {
  weekday: number
  slot: number
  level: Level
}

/**
 * Moves slots from one zone to another. Daylight saving is taken from the week
 * starting on `week`, so the hours line up for the raid week being planned.
 * Times that fall between half hours, from zones on a quarter hour, round down.
 */
export function convertSlots<T extends SlotIn>(slots: T[], from: string, to: string, week: Day): T[] {
  if (from === to) return slots
  const out = new Map<number, T>()
  for (const s of slots) {
    let day = week
    while (weekdayOf(day) !== s.weekday) day = addDays(day, 1)
    const minutes = s.slot * 30
    const instant = localTimeToDate(addDays(day, Math.floor(minutes / 1440)), Math.floor(minutes / 60) % 24, minutes % 60, from)
    const p = localParts(instant, to)
    const weekday = weekdayOf(p)
    const slot = Math.floor((p.h * 60 + p.mi) / 30)
    const key = slotKey(weekday, slot)
    // Free wins if two slots land in the same place.
    if (out.get(key)?.level !== 'free') out.set(key, { ...s, weekday, slot })
  }
  return [...out.values()]
}

/** Everyone's rows moved into one zone. Rows with no zone are Adelaide time. */
export function rowsIn<T extends SlotIn & { player_id: string; time_zone?: string | null }>(
  rows: T[],
  zone: string,
  week: Day,
): T[] {
  const groups = new Map<string, T[]>()
  for (const r of rows) {
    const key = `${r.player_id} ${r.time_zone || GUILD_TIME_ZONE}`
    groups.set(key, [...(groups.get(key) ?? []), r])
  }
  return [...groups].flatMap(([key, list]) => {
    const from = key.slice(key.indexOf(' ') + 1)
    try {
      return convertSlots(list, from, zone, week)
    } catch {
      return convertSlots(list, GUILD_TIME_ZONE, zone, week)
    }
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

/** "Thursday 8 pm to 11 pm" for `length` slots from `slot`. A start past midnight is named for the next day. */
export function windowLabel(weekday: number, slot: number, length: number): string {
  return `${DAY_LONG[(weekday + Math.floor(slot / DAY)) % 7]} ${shortClock(slot)} to ${shortClock(slot + length)}`
}

// Who is free -------------------------------------------------------------------

export interface Person {
  id: string
  name: string
  /** The main, or their first character. Null if they haven't added one. */
  main: Character | null
  /** Every role they play on any of their characters. */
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
      roles: new Set(owned.flatMap(rolesOf)),
    }
  })
}

/** Everyone's weeks, by slot key, then player. */
export type GuildWeek = Map<number, Map<string, Level>>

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

/** Who is free in both weeks: each person at the lower of their two levels, and only where they have both. */
export function bothWeeks(a: GuildWeek, b: GuildWeek): GuildWeek {
  const index: GuildWeek = new Map()
  for (const [key, first] of a) {
    const second = b.get(key)
    if (!second) continue
    const slot = new Map<string, Level>()
    for (const [id, level] of first) {
      const other = second.get(id)
      if (other) slot.set(id, level === 'free' && other === 'free' ? 'free' : 'maybe')
    }
    if (slot.size > 0) index.set(key, slot)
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
  for (let mask = 1; mask < 8; mask++) {
    const group = RAID_ROLES.filter((_, i) => mask & (1 << i))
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
export function bestStarts(
  index: GuildWeek,
  people: Person[],
  size: number,
  length: number,
  range = { first: FIRST_SLOT, last: LAST_SLOT },
  limit = 5,
): Start[] {
  const candidates: Start[] = []
  for (const weekday of WEEK_ORDER) {
    for (let slot = range.first; slot + length - 1 <= range.last; slot++) {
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
