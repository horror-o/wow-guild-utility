import { describe, expect, it } from 'vitest'
import {
  zoneLabel,
  addDays,
  countdown,
  formatRaidTime,
  formatShortTime,
  formatWeek,
  landingWeek,
  localParts,
  localTimeToDate,
  localToday,
  parseDayKey,
  shortDay,
  weekStart,
  zoneName,
  zoneTitle,
} from './time'

const ADL = 'Australia/Adelaide'

describe('time zones', () => {
  it('turns Adelaide summer time into UTC', () => {
    // Adelaide is UTC+10:30 in December.
    expect(localTimeToDate({ y: 2026, m: 12, d: 11 }, 20, 0, ADL).toISOString()).toBe('2026-12-11T09:30:00.000Z')
  })

  it('turns Adelaide winter time into UTC', () => {
    // And UTC+9:30 in June.
    expect(localTimeToDate({ y: 2027, m: 6, d: 3 }, 19, 30, ADL).toISOString()).toBe('2027-06-03T10:00:00.000Z')
  })

  it('reads an instant back as Adelaide time', () => {
    expect(localParts(new Date('2026-12-14T09:00:00Z'), ADL)).toEqual({ y: 2026, m: 12, d: 14, h: 19, mi: 30 })
  })

  it('shows the same raid in another zone', () => {
    const at = new Date('2026-12-11T09:30:00Z')
    expect(formatRaidTime(at, 'Australia/Perth')).toBe('Friday 11 December, 5:30 pm')
    expect(formatRaidTime(at, 'America/Los_Angeles')).toBe('Friday 11 December, 1:30 am')
    expect(localTimeToDate({ y: 2026, m: 12, d: 11 }, 1, 30, 'America/Los_Angeles').toISOString()).toBe(at.toISOString())
  })

  it('names zones by their city', () => {
    expect(zoneName(ADL)).toBe('Adelaide')
    expect(zoneName('America/Los_Angeles')).toBe('Los Angeles')
  })

  it('formats raid times', () => {
    const at = new Date('2026-12-11T09:30:00Z')
    expect(formatRaidTime(at, ADL)).toBe('Friday 11 December, 8:00 pm')
    expect(formatShortTime(at, ADL)).toBe('8 pm')
    expect(formatShortTime(new Date('2026-12-14T09:00:00Z'), ADL)).toBe('7:30 pm')
  })
})

describe('raid weeks', () => {
  it('open on the next raid when it is within two weeks', () => {
    const now = new Date('2026-12-04T01:30:00Z') // Friday 4 December in Adelaide
    expect(landingWeek(new Date('2026-12-10T06:30:00Z'), now, ADL)).toEqual({ y: 2026, m: 12, d: 9 })
    expect(landingWeek(new Date('2026-12-17T09:30:00Z'), now, ADL)).toEqual({ y: 2026, m: 12, d: 16 })
  })

  it('stay on this week when the next raid is further off or there is none', () => {
    const now = new Date('2026-12-04T01:30:00Z')
    expect(landingWeek(new Date('2026-12-20T09:30:00Z'), now, ADL)).toEqual({ y: 2026, m: 12, d: 2 })
    expect(landingWeek(null, now, ADL)).toEqual({ y: 2026, m: 12, d: 2 })
  })

  it('start on Wednesday, the day of the reset in Adelaide', () => {
    expect(weekStart({ y: 2026, m: 12, d: 8 })).toEqual({ y: 2026, m: 12, d: 2 })
    expect(weekStart({ y: 2026, m: 12, d: 9 })).toEqual({ y: 2026, m: 12, d: 9 })
    expect(weekStart({ y: 2026, m: 12, d: 15 })).toEqual({ y: 2026, m: 12, d: 9 })
    expect(weekStart({ y: 2026, m: 12, d: 16 })).toEqual({ y: 2026, m: 12, d: 16 })
  })

  it('put a Wednesday raid after the reset and a Tuesday raid before it, here and in Los Angeles', () => {
    const tuesday = new Date('2026-12-15T09:30:00Z') // Tuesday 8 pm in Adelaide
    const wednesday = new Date('2026-12-16T09:30:00Z') // Wednesday 8 pm in Adelaide
    for (const zone of [ADL, 'America/Los_Angeles']) {
      expect(weekStart(localToday(tuesday, zone))).toEqual({ y: 2026, m: 12, d: 9 })
      expect(weekStart(localToday(wednesday, zone))).toEqual({ y: 2026, m: 12, d: 16 })
    }
  })

  it('cross months and years', () => {
    expect(addDays({ y: 2026, m: 12, d: 31 }, 6)).toEqual({ y: 2027, m: 1, d: 6 })
    expect(formatWeek({ y: 2026, m: 12, d: 31 })).toBe('31 December to 6 January')
    expect(formatWeek({ y: 2026, m: 12, d: 10 })).toBe('10 to 16 December')
    expect(shortDay({ y: 2027, m: 1, d: 10 })).toBe('Sun 10 Jan')
  })

  it('only accept real days from the address bar', () => {
    expect(parseDayKey('2026-12-09')).toEqual({ y: 2026, m: 12, d: 9 })
    expect(parseDayKey('2026-02-30')).toBeNull()
    expect(parseDayKey('soon')).toBeNull()
  })
})

describe('countdown', () => {
  const start = new Date('2026-12-11T09:30:00Z')

  it('counts days, hours and minutes, rounding up the minute', () => {
    expect(countdown(start, new Date('2026-12-04T00:09:30Z'))).toEqual({ state: 'upcoming', days: 7, hours: 9, minutes: 21 })
  })

  it('shows a raid as under way for four hours', () => {
    expect(countdown(start, new Date('2026-12-11T10:00:00Z'))).toEqual({ state: 'live' })
    expect(countdown(start, new Date('2026-12-11T13:30:00Z'))).toEqual({ state: 'over' })
  })
})

describe('zoneLabel', () => {
  const summer = new Date('2026-12-10T10:00:00Z')
  const winter = new Date('2026-07-10T10:00:00Z')
  it('names Australian zones with daylight saving', () => {
    expect(zoneLabel(summer, 'Australia/Adelaide')).toBe('ACDT (UTC+10:30)')
    expect(zoneLabel(winter, 'Australia/Adelaide')).toBe('ACST (UTC+9:30)')
    expect(zoneLabel(summer, 'Australia/Perth')).toBe('AWST (UTC+8)')
    expect(zoneLabel(summer, 'Australia/Sydney')).toBe('AEDT (UTC+11)')
  })
  it('names American zones', () => {
    expect(zoneLabel(summer, 'America/Los_Angeles')).toBe('PST (UTC-8)')
  })
  it('falls back to the offset', () => {
    expect(zoneLabel(summer, 'Asia/Singapore')).toBe('UTC+8')
    expect(zoneLabel(summer, 'Europe/London')).toBe('UTC')
  })
})

describe('zoneTitle', () => {
  const summer = new Date('2026-12-10T10:00:00Z')
  it('puts the place before the clock', () => {
    expect(zoneTitle(summer, 'Australia/Adelaide')).toBe('Adelaide, ACDT (UTC+10:30)')
    expect(zoneTitle(summer, 'Asia/Singapore')).toBe('Singapore, UTC+8')
  })
  it('says UTC once', () => {
    expect(zoneTitle(summer, 'UTC')).toBe('UTC')
  })
})
