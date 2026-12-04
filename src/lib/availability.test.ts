import { describe, expect, it } from 'vitest'
import {
  bestStarts,
  buildPeople,
  canFill,
  crowd,
  guildWeek,
  roleCounts,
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
    Array.from({ length: to - from }, (_, i) => ({ player_id: p.id, weekday, slot: from + i, level, updated_at: '' })),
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
    expect(weekToRows(week)).toEqual([
      { weekday: 4, slot: 40, level: 'free' },
      { weekday: 6, slot: 49, level: 'maybe' },
    ])
  })
})

describe('buildPeople', () => {
  it('uses the main and every role their characters fill', () => {
    const c = (id: string, role: RaidRole, is_main: boolean): Character => ({
      id,
      owner_id: 'p1',
      name: id,
      class: 'Druid',
      spec: null,
      role,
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
      [c('Alt', 'tank', false), c('Main', 'healer', true)],
    )
    expect(p.main?.name).toBe('Main')
    expect([...p.roles].sort()).toEqual(['healer', 'tank'])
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
      { player_id: 'b', weekday: 4, slot: 42, level: 'maybe', updated_at: '' },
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

  it('stays inside the evening', () => {
    const index = guildWeek(rows(ten, 4, 46, 52))
    const starts = bestStarts(index, ten, 10, 6)
    expect(starts).toHaveLength(1)
    expect(starts[0].slot).toBe(46)
  })
})
