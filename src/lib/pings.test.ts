import { describe, expect, it } from 'vitest'
import { firstCharacter, isNew, pingSummary, pingsByDay } from './pings'

const chars = [
  { owner_id: 'a', name: 'Grom Hellscream', created_at: '2026-12-04T05:00:00Z' },
  { owner_id: 'a', name: 'Thrall Earthfury', created_at: '2026-12-03T05:00:00Z' },
  { owner_id: 'b', name: 'Jaina Tidecaller', created_at: '2026-12-01T05:00:00Z' },
]

describe('firstCharacter', () => {
  it('picks the character the player made first', () => {
    expect(firstCharacter(chars, 'a')?.name).toBe('Thrall Earthfury')
  })
  it('is empty for a player with no characters', () => {
    expect(firstCharacter(chars, 'c')).toBeUndefined()
  })
})

describe('pingsByDay', () => {
  const pings = [
    { id: '3', changed_at: '2026-12-05T14:00:00Z' },
    { id: '2', changed_at: '2026-12-05T12:00:00Z' },
    { id: '1', changed_at: '2026-12-04T10:00:00Z' },
  ]
  it('groups by the viewer day, newest first', () => {
    // 12:00 UTC on the 5th is 10:30 pm in Adelaide, 14:00 is half past midnight.
    const days = pingsByDay(pings, 'Australia/Adelaide')
    expect(days.map((g) => [g.day.d, g.pings.map((p) => p.id)])).toEqual([
      [6, ['3']],
      [5, ['2']],
      [4, ['1']],
    ])
  })
  it('uses the viewer zone', () => {
    const days = pingsByDay(pings, 'America/Los_Angeles')
    expect(days.map((g) => [g.day.d, g.pings.map((p) => p.id)])).toEqual([
      [5, ['3', '2']],
      [4, ['1']],
    ])
  })
})

describe('isNew', () => {
  const ping = { changed_at: '2026-12-05T12:00:00Z' }
  it('is new to an officer who never looked', () => {
    expect(isNew(ping, null)).toBe(true)
  })
  it('compares instants, not text', () => {
    expect(isNew(ping, '2026-12-05T12:00:00+00:00')).toBe(false)
    expect(isNew(ping, '2026-12-05T11:59:59.999Z')).toBe(true)
  })
})

describe('pingSummary', () => {
  // Thursday 17 December 2026, 8 pm in Adelaide.
  const raid = { instance: 'Barrow Deeps', title: 'Team A', starts_at: '2026-12-17T09:30:00Z' }
  const zone = 'Australia/Adelaide'
  it('names the raid and day for signups', () => {
    expect(pingSummary({ kind: 'signup', answer: 'absent' }, raid, zone)).toBe("can't make Barrow Deeps (Team A), Thu 17")
    expect(pingSummary({ kind: 'signup', answer: 'coming' }, raid, zone)).toBe('back in for Barrow Deeps (Team A), Thu 17')
    expect(pingSummary({ kind: 'signup', answer: 'maybe' }, raid, zone)).toBe('maybe for Barrow Deeps (Team A), Thu 17')
  })
  it('uses the viewer time zone for the day', () => {
    expect(pingSummary({ kind: 'signup', answer: 'absent' }, raid, 'America/Los_Angeles')).toBe(
      "can't make Barrow Deeps (Team A), Thu 17",
    )
    expect(pingSummary({ kind: 'signup', answer: 'absent' }, { ...raid, starts_at: '2026-12-17T14:00:00Z' }, 'Asia/Tokyo')).toBe(
      "can't make Barrow Deeps (Team A), Thu 17",
    )
  })
  it('covers availability and claims', () => {
    expect(pingSummary({ kind: 'availability', answer: null })).toBe('changed availability')
    expect(pingSummary({ kind: 'claim', answer: null })).toBe('linked by character name')
  })
})
