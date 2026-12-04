import { describe, expect, it } from 'vitest'
import {
  addDays,
  countdown,
  formatRaidTime,
  formatShortTime,
  formatWeek,
  guildParts,
  guildTimeToDate,
  parseDayKey,
  weekStart,
} from './time'

describe('guild time', () => {
  it('turns Adelaide summer time into UTC', () => {
    // Adelaide is UTC+10:30 in December.
    expect(guildTimeToDate({ y: 2026, m: 12, d: 11 }, 20, 0).toISOString()).toBe('2026-12-11T09:30:00.000Z')
  })

  it('turns Adelaide winter time into UTC', () => {
    // And UTC+9:30 in June.
    expect(guildTimeToDate({ y: 2027, m: 6, d: 3 }, 19, 30).toISOString()).toBe('2027-06-03T10:00:00.000Z')
  })

  it('reads an instant back as Adelaide time', () => {
    expect(guildParts(new Date('2026-12-14T09:00:00Z'))).toEqual({ y: 2026, m: 12, d: 14, h: 19, mi: 30 })
  })

  it('formats raid times', () => {
    const at = new Date('2026-12-11T09:30:00Z')
    expect(formatRaidTime(at)).toBe('Friday 11 December, 8:00 pm')
    expect(formatShortTime(at)).toBe('8 pm')
    expect(formatShortTime(new Date('2026-12-14T09:00:00Z'))).toBe('7:30 pm')
  })
})

describe('raid weeks', () => {
  it('start on Wednesday', () => {
    expect(weekStart({ y: 2026, m: 12, d: 9 })).toEqual({ y: 2026, m: 12, d: 9 })
    expect(weekStart({ y: 2026, m: 12, d: 15 })).toEqual({ y: 2026, m: 12, d: 9 })
    expect(weekStart({ y: 2026, m: 12, d: 16 })).toEqual({ y: 2026, m: 12, d: 16 })
  })

  it('cross months and years', () => {
    expect(addDays({ y: 2026, m: 12, d: 30 }, 6)).toEqual({ y: 2027, m: 1, d: 5 })
    expect(formatWeek({ y: 2026, m: 12, d: 30 })).toBe('30 December to 5 January')
    expect(formatWeek({ y: 2026, m: 12, d: 9 })).toBe('9 to 15 December')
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
