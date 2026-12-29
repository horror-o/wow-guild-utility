// Raid times are stored in UTC and shown in the time zone of the device
// looking at them. These helpers work on plain calendar days in that zone so a
// raid lands on the right day for each viewer.

/** Where most of the guild lives, and the zone for anything saved before zones were recorded. */
export const GUILD_TIME_ZONE = 'Australia/Adelaide'

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || GUILD_TIME_ZONE
  } catch {
    return GUILD_TIME_ZONE
  }
}

/** The zone every time on the site is shown in: this device's. */
export const TIME_ZONE = deviceTimeZone()

/** A calendar day in the viewer's time. Month is 1 to 12. */
export interface Day {
  y: number
  m: number
  d: number
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const formats = new Map<string, Intl.DateTimeFormat>()

function partsFormat(zone: string): Intl.DateTimeFormat {
  let format = formats.get(zone)
  if (!format) {
    format = new Intl.DateTimeFormat('en-AU', {
      timeZone: zone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
    })
    formats.set(zone, format)
  }
  return format
}

/** The calendar day and clock time of an instant in a zone. */
export function localParts(date: Date, zone = TIME_ZONE): Day & { h: number; mi: number } {
  const parts = Object.fromEntries(partsFormat(zone).formatToParts(date).map((p) => [p.type, p.value]))
  return {
    y: Number(parts.year),
    m: Number(parts.month),
    d: Number(parts.day),
    h: Number(parts.hour) % 24,
    mi: Number(parts.minute),
  }
}

function offsetMs(instant: number, zone: string): number {
  const p = localParts(new Date(instant), zone)
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Math.floor(instant / 60000) * 60000
}

/** The instant a clock in `zone` shows `h:mi` on `day`, daylight saving included. */
export function localTimeToDate(day: Day, h: number, mi: number, zone = TIME_ZONE): Date {
  const wall = Date.UTC(day.y, day.m - 1, day.d, h, mi)
  let utc = wall - offsetMs(wall, zone)
  utc = wall - offsetMs(utc, zone)
  return new Date(utc)
}

export function localToday(now = new Date(), zone = TIME_ZONE): Day {
  const { y, m, d } = localParts(now, zone)
  return { y, m, d }
}

/** "Adelaide" for Australia/Adelaide, "Los Angeles" for America/Los_Angeles. */
export function zoneName(zone = TIME_ZONE): string {
  const city = zone.split('/').pop() ?? zone
  if (zone.includes('/') && !zone.startsWith('Etc/')) return city.replace(/_/g, ' ')
  const short = new Intl.DateTimeFormat('en-AU', { timeZone: zone, timeZoneName: 'short' })
    .formatToParts(new Date())
    .find((p) => p.type === 'timeZoneName')?.value
  return short ?? zone
}

function zonePart(date: Date, zone: string, locale: string, style: 'short' | 'shortOffset'): string {
  return (
    new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: style })
      .formatToParts(date)
      .find((p) => p.type === 'timeZoneName')?.value ?? ''
  )
}

/**
 * The zone a clock shows on `date`, daylight saving included: "ACDT (UTC+10:30)"
 * in Adelaide in summer, "PST (UTC-8)" in Los Angeles, "UTC+8" where there is no
 * common short name.
 */
export function zoneLabel(date: Date, zone = TIME_ZONE): string {
  const offset = zonePart(date, zone, 'en-AU', 'shortOffset').replace(/^GMT/, 'UTC')
  const utc = offset === 'UTC' || offset === 'UTC+0' ? 'UTC' : offset
  const short = [zonePart(date, zone, 'en-AU', 'short'), zonePart(date, zone, 'en-US', 'short')].find(
    (name) => /^[A-Z]{2,5}$/.test(name) && name !== 'GMT' && name !== 'UTC',
  )
  return short ? `${short} (${utc})` : utc
}

/** "Adelaide, ACDT (UTC+10:30)": the place and the clock it keeps on `date`. */
export function zoneTitle(date: Date, zone = TIME_ZONE): string {
  const name = zoneName(zone)
  const label = zoneLabel(date, zone)
  return label.startsWith(name) ? label : `${name}, ${label}`
}

export function addDays(day: Day, n: number): Day {
  const t = new Date(Date.UTC(day.y, day.m - 1, day.d + n))
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }
}

/** 0 is Sunday. */
export function weekdayOf(day: Day): number {
  return new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay()
}

/**
 * Raid weeks start on Wednesday. The weekly reset on US realms is Tuesday 15:00
 * UTC, which is early Wednesday morning in Adelaide.
 */
export function weekStart(day: Day): Day {
  return addDays(day, -((weekdayOf(day) - 3 + 7) % 7))
}

/** How far ahead the raids page looks for the next raid when it opens. */
const LOOKAHEAD_MS = 14 * 24 * 60 * 60 * 1000

/** The week the raids page opens on: the next raid's week if it starts within two weeks, otherwise this week. */
export function landingWeek(nextRaid: Date | null, now: Date, zone = TIME_ZONE): Day {
  if (nextRaid && nextRaid.getTime() - now.getTime() <= LOOKAHEAD_MS) return weekStart(localToday(nextRaid, zone))
  return weekStart(localToday(now, zone))
}

export function sameDay(a: Day, b: Day): boolean {
  return a.y === b.y && a.m === b.m && a.d === b.d
}

export function dayKey(day: Day): string {
  return `${day.y}-${String(day.m).padStart(2, '0')}-${String(day.d).padStart(2, '0')}`
}

export function parseDayKey(key: string | null | undefined): Day | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key ?? '')
  if (!match) return null
  const day = { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) }
  return sameDay(addDays(day, 0), day) ? day : null
}

export function weekdayName(day: Day): string {
  return WEEKDAYS[weekdayOf(day)]
}

export function monthName(m: number): string {
  return MONTHS[m - 1]
}

/** "Sun 10 Jan" */
export function shortDay(day: Day): string {
  return `${weekdayName(day).slice(0, 3)} ${day.d} ${monthName(day.m).slice(0, 3)}`
}

/** "8:00 pm" */
export function formatClock(h: number, mi: number): string {
  return `${h % 12 || 12}:${String(mi).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

/** "Thursday 11 December, 8:00 pm" in the viewer's time. */
export function formatRaidTime(date: Date, zone = TIME_ZONE): string {
  const p = localParts(date, zone)
  return `${weekdayName(p)} ${p.d} ${monthName(p.m)}, ${formatClock(p.h, p.mi)}`
}

/** "8 pm" or "7:30 pm" in the viewer's time, for tight spaces. */
export function formatShortTime(date: Date, zone = TIME_ZONE): string {
  const { h, mi } = localParts(date, zone)
  return mi === 0 ? `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}` : formatClock(h, mi)
}

/** "9 to 15 December" or "30 December to 5 January". */
export function formatWeek(start: Day): string {
  const end = addDays(start, 6)
  return start.m === end.m
    ? `${start.d} to ${end.d} ${monthName(end.m)}`
    : `${start.d} ${monthName(start.m)} to ${end.d} ${monthName(end.m)}`
}

/** How long a raid is shown as under way after it starts. */
export const RAID_LENGTH_MS = 4 * 60 * 60 * 1000

export type Countdown =
  | { state: 'upcoming'; days: number; hours: number; minutes: number }
  | { state: 'live' }
  | { state: 'over' }

export function countdown(startsAt: Date, now: Date): Countdown {
  const ms = startsAt.getTime() - now.getTime()
  if (ms <= -RAID_LENGTH_MS) return { state: 'over' }
  if (ms <= 0) return { state: 'live' }
  const minutes = Math.ceil(ms / 60000)
  return {
    state: 'upcoming',
    days: Math.floor(minutes / 1440),
    hours: Math.floor(minutes / 60) % 24,
    minutes: minutes % 60,
  }
}
