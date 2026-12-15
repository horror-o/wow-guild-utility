import { describe, expect, it } from 'vitest'
import {
  alternates,
  bestStarts,
  bothWeeks,
  buildPeople,
  cycleStarts,
  cycleWeekOf,
  rowsForWeek,
  canFill,
  convertSlots,
  crowd,
  fromKey,
  gridHours,
  guildWeek,
  roleCounts,
  rowsIn,
  slotClock,
  slotKey,
  slotLabel,
  weekFromRows,
  weekToRows,
  windowLabel,
  type AvailabilityRow,
  type Level,
  type Person,
} from './availability'
import type { Character, RaidRole } from './types'

const ADL = 'Australia/Adelaide'
/** The raid week of 9 December 2026, when Adelaide is on summer time and Los Angeles is not. */
const WEEK = { y: 2026, m: 12, d: 9 }

function person(id: string, ...roles: RaidRole[]): Person {
  return { id, name: id, main: null, roles: new Set(roles) }
}

function team(tanks: number, healers: number, damage: number): Person[] {
  return [
    ...Array.from({ length: tanks }, (_, i) => person(`t${i}`, 'tank')),
    ...Array.from({ length: healers }, (_, i) => person(`h${i}`, 'healer')),
    ...Array.from({ length: damage }, (_, i) => person(`d${i}`, 'damage')),
  ]
}

function rows(people: Person[], weekday: number, from: number, to: number, level: Level = 'free'): AvailabilityRow[] {
  return people.flatMap((p) =>
    Array.from({ length: to - from }, (_, i) => ({ player_id: p.id, cycle_week: 0 as const, weekday, slot: from + i, level, time_zone: ADL, updated_at: '' })),
  )
}

describe('slot labels', () => {
  it('reads half hours from midnight, past midnight too', () => {
    expect(slotLabel(24)).toBe('12 pm')
    expect(slotLabel(40)).toBe('8 pm')
    expect(slotLabel(48)).toBe('12 am')
    expect(slotClock(41)).toBe('8:30 pm')
    expect(slotClock(51)).toBe('1:30 am')
  })

  it('names a window by its start and end', () => {
    expect(windowLabel(4, 40, 6)).toBe('Thursday 8 pm to 11 pm')
    expect(windowLabel(5, 45, 6)).toBe('Friday 10:30 pm to 1:30 am')
  })
})

describe('a week', () => {
  it('round trips through rows', () => {
    const week = weekFromRows([
      { weekday: 4, slot: 40, level: 'free' },
      { weekday: 6, slot: 49, level: 'maybe' },
    ])
    expect(week.get(slotKey(6, 49))).toBe('maybe')
    // Half past midnight after Saturday is early Sunday.
    expect(weekToRows(week)).toEqual([
      { weekday: 4, slot: 40, level: 'free' },
      { weekday: 0, slot: 1, level: 'maybe' },
    ])
    expect(slotKey(6, 49)).toBe(slotKey(0, 1))
  })
})

describe('buildPeople', () => {
  it('uses the main and every role their characters fill', () => {
    const c = (id: string, role: RaidRole, is_main: boolean, roles: RaidRole[] = [role]): Character => ({
      id,
      owner_id: 'p1',
      name: id,
      class: 'Druid',
      spec: null,
      role,
      roles,
      level: 60,
      is_main,
      ready_for_raids: true,
      created_at: '',
    })
    const [p, q] = buildPeople(
      [
        { id: 'p1', display_name: 'Sam' },
        { id: 'p2', display_name: 'Lee' },
      ],
      [c('Alt', 'tank', false), c('Main', 'healer', true, ['healer', 'damage'])],
    )
    expect(p.main?.name).toBe('Main')
    expect([...p.roles].sort()).toEqual(['damage', 'healer', 'tank'])
    expect(q.main).toBeNull()
    expect(q.roles.size).toBe(0)
  })
})

describe('canFill', () => {
  it('needs 2 tanks, 3 healers and 5 damage for 10', () => {
    expect(canFill(team(2, 3, 5), 10)).toBe(true)
    expect(canFill(team(1, 3, 6), 10)).toBe(false)
    expect(canFill(team(2, 2, 6), 10)).toBe(false)
    expect(canFill(team(2, 3, 4), 10)).toBe(false)
  })

  it('lets someone with an alt cover a gap, but only once', () => {
    const flex = person('flex', 'tank', 'healer')
    expect(canFill([...team(1, 3, 5), flex], 10)).toBe(true)
    expect(canFill([...team(1, 2, 5), flex, person('x', 'damage')], 10)).toBe(false)
  })

  it('ignores people with no characters', () => {
    expect(canFill([...team(2, 3, 4), person('none')], 10)).toBe(false)
  })

  it('counts roles with alts', () => {
    expect(roleCounts([person('a', 'tank', 'damage'), person('b', 'healer')])).toEqual({ tank: 1, healer: 1, damage: 1 })
  })
})

describe('crowd', () => {
  it('splits free from free if needed over a window', () => {
    const [a, b, c] = [person('a'), person('b'), person('c')]
    const index = guildWeek([
      ...rows([a, b, c], 4, 40, 46),
      { player_id: 'b', cycle_week: 0 as const, weekday: 4, slot: 42, level: 'maybe' as const, time_zone: ADL, updated_at: '' },
    ])
    // c leaves an hour early.
    index.get(slotKey(4, 45))?.delete('c')
    const result = crowd(index, [a, b, c], 4, 40, 6)
    expect(result.free.map((p) => p.id)).toEqual(['a'])
    expect(result.maybe.map((p) => p.id)).toEqual(['b'])
    expect(crowd(index, [a, b, c], 4, 40).free).toHaveLength(3)
  })
})

describe('bestStarts', () => {
  const ten = team(2, 3, 5)
  const few = [person('x1', 'tank'), person('x2', 'healer'), person('x3', 'damage')]

  it('puts a full team first, then the biggest crowd', () => {
    const index = guildWeek([
      // Ten people on Thursday 8 to 11, a crowd of three on Sunday all evening.
      ...rows(ten, 4, 40, 46),
      ...rows(few, 0, 36, 48),
    ])
    const starts = bestStarts(index, [...ten, ...few], 10, 6)
    expect(starts[0]).toMatchObject({ weekday: 4, slot: 40, team: true })
    expect(starts[0].free).toHaveLength(10)
    expect(starts[1]).toMatchObject({ weekday: 0, team: false })
  })

  it('skips times overlapping a better one on the same day', () => {
    const index = guildWeek(rows(ten, 4, 36, 52))
    const starts = bestStarts(index, ten, 10, 6)
    for (const a of starts) {
      for (const b of starts) {
        if (a !== b) expect(a.slot + a.length <= b.slot || b.slot + b.length <= a.slot).toBe(true)
      }
    }
    expect(starts.length).toBeGreaterThan(1)
  })

  it('notes a team that needs the free if needed people', () => {
    const people = [...team(2, 3, 3), person('m1', 'damage'), person('m2', 'damage')]
    const index = guildWeek([...rows(people.slice(0, 8), 1, 40, 46), ...rows(people.slice(8), 1, 40, 46, 'maybe')])
    const [start] = bestStarts(index, people, 10, 6)
    expect(start).toMatchObject({ team: false, teamIfNeeded: true })
  })

  it('stays inside the evening, which ends at 2 am', () => {
    const index = guildWeek(rows(ten, 4, 46, 52))
    const starts = bestStarts(index, ten, 10, 6)
    expect(starts).toHaveLength(1)
    expect(starts[0].slot).toBe(46)
    expect(windowLabel(4, 46, 6)).toBe('Thursday 11 pm to 2 am')
  })
})

describe('time zones', () => {
  it('moves a Perth evening into Adelaide time', () => {
    // Perth is two and a half hours behind Adelaide in December.
    const [s] = convertSlots([{ weekday: 4, slot: 38, level: 'free' as const }], 'Australia/Perth', ADL, WEEK)
    expect(s).toMatchObject({ weekday: 4, slot: 43 })
  })

  it('moves a late night into the next morning', () => {
    // 11 pm Thursday in Perth is 1:30 am Friday in Adelaide.
    const [s] = convertSlots([{ weekday: 4, slot: 46, level: 'free' as const }], 'Australia/Perth', ADL, WEEK)
    expect(s).toMatchObject({ weekday: 5, slot: 3 })
    expect(fromKey(slotKey(s.weekday, s.slot))).toEqual({ weekday: 4, slot: 51 })
  })

  it('crosses the date line both ways', () => {
    // 8 pm Thursday in Adelaide is 1:30 am Thursday in Los Angeles.
    const there = convertSlots([{ weekday: 4, slot: 40, level: 'maybe' as const }], ADL, 'America/Los_Angeles', WEEK)
    expect(there).toEqual([{ weekday: 4, slot: 3, level: 'maybe' }])
    const back = convertSlots(there, 'America/Los_Angeles', ADL, WEEK)
    expect(back).toEqual([{ weekday: 4, slot: 40, level: 'maybe' }])
  })

  it('reads slots saved past midnight', () => {
    // 1 am after Thursday, saved as slot 50, is 1 am Friday.
    const [s] = convertSlots([{ weekday: 4, slot: 50, level: 'free' as const }], ADL, 'Australia/Perth', WEEK)
    expect(s).toMatchObject({ weekday: 4, slot: 45 })
  })

  it('follows daylight saving in the week asked for', () => {
    // In June Adelaide is UTC+9:30, so Perth is only one and a half hours behind.
    const [s] = convertSlots([{ weekday: 4, slot: 38, level: 'free' as const }], 'Australia/Perth', ADL, { y: 2027, m: 6, d: 3 })
    expect(s).toMatchObject({ weekday: 4, slot: 41 })
  })

  it('moves everyone into the viewer zone, treating old rows as Adelaide time', () => {
    const rows = [
      { player_id: 'a', weekday: 4, slot: 40, level: 'free' as const, time_zone: ADL },
      { player_id: 'b', weekday: 4, slot: 35, level: 'free' as const, time_zone: 'Australia/Perth' },
      { player_id: 'c', weekday: 4, slot: 40, level: 'free' as const, time_zone: '' },
    ]
    expect(rowsIn(rows, ADL, WEEK).map((r) => [r.player_id, r.weekday, r.slot])).toEqual([
      ['a', 4, 40],
      ['b', 4, 40],
      ['c', 4, 40],
    ])
  })

  it('shows the guild raid hours in each zone', () => {
    // 9 am to 2 am in Adelaide.
    expect(gridHours(ADL, WEEK)).toEqual({ first: 18, last: 51, dayStart: 4 })
    // 6:30 am to 11:30 pm in Perth, widened to whole hours.
    expect(gridHours('Australia/Perth', WEEK)).toEqual({ first: 12, last: 47, dayStart: 0 })
    // 8:30 am to 1:30 am in Brisbane, which has no daylight saving.
    expect(gridHours('Australia/Brisbane', WEEK)).toEqual({ first: 16, last: 51, dayStart: 4 })
    // 2:30 pm to 7:30 am in Los Angeles.
    expect(gridHours('America/Los_Angeles', WEEK)).toEqual({ first: 28, last: 63, dayStart: 16 })
    // 12:30 pm to 5:30 am in Honolulu.
    expect(gridHours('Pacific/Honolulu', WEEK)).toEqual({ first: 24, last: 59, dayStart: 12 })
    // In Moscow 9 am Adelaide is 1:30 am, so the hours sit after midnight on the evening before.
    expect(gridHours('Europe/Moscow', WEEK)).toEqual({ first: 50, last: 85, dayStart: 38 })
  })
})

describe('raid nights across midnight', () => {
  const LA = 'America/Los_Angeles'
  const ten = team(2, 3, 5)

  it('keeps a whole raid night in one column for a viewer far away', () => {
    // Ten people free 8 to 11 pm Thursday in Adelaide is 1:30 to 4:30 am Thursday in Los Angeles.
    const local = rowsIn(rows(ten, 4, 40, 46), LA, WEEK)
    const index = guildWeek(local)
    const range = gridHours(LA, WEEK)
    const [best] = bestStarts(index, ten, 10, 6, range)
    expect(best).toMatchObject({ team: true })
    expect(best.free).toHaveLength(10)
    expect(windowLabel(best.weekday, best.slot, 6)).toBe('Thursday 1:30 am to 4:30 am')
  })

  it('counts a window that runs past midnight', () => {
    const index = guildWeek(rows(ten, 4, 44, 52))
    expect(crowd(index, ten, 4, 46, 6).free).toHaveLength(10)
    expect(windowLabel(4, 46, 6)).toBe('Thursday 11 pm to 2 am')
  })

})

describe('two week schedules', () => {
  const row = (player_id: string, cycle_week: 0 | 1 | 2, slot: number, level: Level = 'free') => ({
    player_id,
    cycle_week,
    weekday: 4,
    slot,
    level,
    time_zone: ADL,
  })

  it('counts Week A from the raid week of 9 December 2026', () => {
    expect(cycleWeekOf(WEEK)).toBe(1)
    expect(cycleWeekOf({ y: 2026, m: 12, d: 9 })).toBe(1)
    expect(cycleWeekOf({ y: 2026, m: 12, d: 15 })).toBe(1)
    expect(cycleWeekOf({ y: 2026, m: 12, d: 16 })).toBe(2)
    expect(cycleWeekOf({ y: 2026, m: 12, d: 23 })).toBe(1)
    expect(cycleWeekOf({ y: 2027, m: 3, d: 31 })).toBe(1)
    expect(cycleWeekOf({ y: 2026, m: 12, d: 8 })).toBe(2)
  })

  it('dates each week from the one it is now', () => {
    expect(cycleStarts(WEEK)).toEqual({ 1: WEEK, 2: { y: 2026, m: 12, d: 16 } })
    expect(cycleStarts({ y: 2026, m: 12, d: 16 })).toEqual({ 1: { y: 2026, m: 12, d: 23 }, 2: { y: 2026, m: 12, d: 16 } })
  })

  it('uses each player\'s matching week, and every week rows in both', () => {
    const rows = [row('weekly', 0, 40), row('alt', 1, 40), row('alt', 2, 44)]
    expect(alternates(rows)).toBe(true)
    expect(alternates([row('weekly', 0, 40)])).toBe(false)
    const a = rowsForWeek(rows, ADL, WEEK)
    const b = rowsForWeek(rows, ADL, { y: 2026, m: 12, d: 16 })
    expect(a.map((r) => `${r.player_id} ${r.slot}`)).toEqual(['weekly 40', 'alt 40'])
    expect(b.map((r) => `${r.player_id} ${r.slot}`)).toEqual(['weekly 40', 'alt 44'])
  })

  it('counts someone in both weeks only where they are free in both', () => {
    const a = guildWeek([row('weekly', 0, 40), row('alt', 1, 40), row('alt', 1, 41), row('half', 1, 40)])
    const b = guildWeek([row('weekly', 0, 40), row('alt', 2, 40, 'maybe'), row('half', 2, 41)])
    const both = bothWeeks(a, b)
    expect(Object.fromEntries(both.get(slotKey(4, 40)) ?? [])).toEqual({ weekly: 'free', alt: 'maybe' })
    expect(both.has(slotKey(4, 41))).toBe(false)
  })
})
