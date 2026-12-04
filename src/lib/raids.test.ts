import { describe, expect, it } from 'vitest'
import { composition, firstReserveFor, formation, leaderChoices, reserveList, teamSummary } from './raids'
import type { Character, RaidRole, SignupWithCharacter } from './types'

let n = 0
function signup(role: RaidRole, extra: Partial<SignupWithCharacter> = {}): SignupWithCharacter {
  n += 1
  const character: Character = {
    id: `c${n}`,
    owner_id: `p${n}`,
    name: `Name${n}`,
    class: 'Warrior',
    spec: null,
    role,
    level: 60,
    is_main: true,
    ready_for_raids: true,
    created_at: '',
  }
  return {
    id: `s${n}`,
    raid_id: 'r1',
    character_id: character.id,
    player_id: character.owner_id,
    answer: 'coming',
    placement: 'team',
    reserve_order: n,
    created_at: `2026-12-0${n % 9}T00:00:00Z`,
    character,
    ...extra,
  }
}

describe('composition', () => {
  it('wants 2 tanks, 3 healers and 5 damage in a 10-man', () => {
    expect(composition(10)).toEqual({ tank: 2, healer: 3, damage: 5 })
  })
  it('adds up to the raid size', () => {
    for (const size of [5, 10, 20, 40]) {
      const c = composition(size)
      expect(c.tank + c.healer + c.damage).toBe(size)
    }
  })
})

describe('teamSummary', () => {
  it('lists what a team is missing', () => {
    const team = [signup('tank'), signup('tank'), signup('healer'), signup('healer'), signup('damage'), signup('damage')]
    const summary = teamSummary(10, team, false)
    expect(summary.open).toEqual({ tank: 0, healer: 1, damage: 3 })
    expect(summary.issues).toEqual(['No raid leader yet', 'Needs a healer', 'Needs 3 damage dealers'])
  })

  it('never shows more open places than are left', () => {
    const team = [...Array.from({ length: 9 }, () => signup('damage'))]
    const summary = teamSummary(10, team, true)
    expect(summary.open.tank + summary.open.healer + summary.open.damage).toBe(1)
    expect(summary.open.tank).toBe(1)
  })
})

describe('reserves', () => {
  it('keep the leaders order and leave out people who cannot come', () => {
    const a = signup('healer', { placement: 'reserve', reserve_order: 2 })
    const b = signup('damage', { placement: 'reserve', reserve_order: 1 })
    const c = signup('tank', { placement: 'reserve', reserve_order: 3, answer: 'absent' })
    const list = reserveList([a, b, c, signup('tank')])
    expect(list.map((s) => s.id)).toEqual([b.id, a.id])
    expect(firstReserveFor('healer', list)?.id).toBe(a.id)
    expect(firstReserveFor('tank', list)).toBeUndefined()
  })
})

describe('formation', () => {
  it('puts tanks in front, healers at the back and fills open places', () => {
    const team = [signup('healer'), signup('tank'), signup('damage')]
    const { pins } = formation(team, { tank: 1, healer: 2, damage: 4 }, 6)
    expect(pins).toHaveLength(10)
    const tank = pins.find((p) => p.role === 'tank')!
    const healer = pins.find((p) => p.role === 'healer')!
    expect(tank.y).toBeLessThan(healer.y)
    expect(pins.filter((p) => p.kind === 'open')).toHaveLength(7)
  })

  it('splits a big role into rows and keeps everyone on the table', () => {
    const team = Array.from({ length: 12 }, () => signup('damage'))
    const { pins } = formation(team, { tank: 0, healer: 0, damage: 0 }, 6)
    expect(new Set(pins.map((p) => p.y)).size).toBeGreaterThan(1)
    for (const p of pins) {
      expect(p.x).toBeGreaterThanOrEqual(10)
      expect(p.x).toBeLessThanOrEqual(90)
    }
  })
})

describe('leaderChoices', () => {
  const players = [
    { id: 'gm', role: 'gm' as const },
    { id: 'off', role: 'officer' as const },
    { id: 'rl', role: 'raid_leader' as const },
    { id: 'm', role: 'member' as const },
  ]
  const character = (name: string, owner_id: string) => ({ id: name, name, owner_id })

  it('offers every character, the GM and officers first, each by name', () => {
    const groups = leaderChoices(
      [
        character('Zug', 'm'),
        character('Thorn', 'gm'),
        character('Alba', 'm'),
        character('Brisk', 'rl'),
        character('Corvo', 'off'),
        character('Nobody', 'gone'),
      ],
      players,
    )
    expect(groups.map((g) => [g.label, g.characters.map((c) => c.name)])).toEqual([
      ['GM and officers', ['Corvo', 'Thorn']],
      ['Everyone else', ['Alba', 'Brisk', 'Nobody', 'Zug']],
    ])
  })

  it('leaves out an empty group', () => {
    expect(leaderChoices([character('Alba', 'm')], players).map((g) => g.label)).toEqual(['Everyone else'])
  })
})
