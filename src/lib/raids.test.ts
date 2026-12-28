import { describe, expect, it } from 'vitest'
import {
  composition,
  firstReserveFor,
  firstReserveWhoCould,
  formation,
  leaderChoices,
  mainTankOf,
  raidName,
  switchRoles,
  raidComposition,
  reserveList,
  rowWidth,
  sceneFor,
  stepComposition,
  tankDuty,
  teamName,
  teamSummary,
} from './raids'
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
    roles: [role],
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
    role: null,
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

  it('stands the main tank in the middle of the front row', () => {
    const tanks = [signup('tank'), signup('tank'), signup('tank')]
    const at = (main: string) =>
      formation(tanks, { tank: 0, healer: 0, damage: 0 }, 6, main).pins.findIndex(
        (p) => p.kind === 'player' && p.signup.id === main,
      )
    for (const t of tanks) expect(at(t.id)).toBe(1)
  })

  const full = (size: number, perRow: number) => formation([], composition(size), perRow)

  it('fits every team on the same table', () => {
    for (const size of [10, 20, 40]) {
      for (const narrow of [false, true]) {
        const { pins } = full(size, rowWidth(size, narrow))
        expect(pins).toHaveLength(size)
        for (const p of pins) {
          expect(p.y).toBeGreaterThan(20)
          expect(p.y).toBeLessThan(97)
        }
      }
    }
  })

  it('stands a bigger team in wider rows', () => {
    expect(rowWidth(40, false)).toBeGreaterThan(rowWidth(10, false))
    expect(rowWidth(20, true)).toBeGreaterThan(rowWidth(10, true))
    expect(rowWidth(40, true)).toBeGreaterThan(rowWidth(20, true))
  })

  it('spreads a 20 on a phone as wide as a 10', () => {
    const span = (size: number) => {
      const xs = full(size, rowWidth(size, true)).pins.map((p) => p.x)
      return Math.max(...xs) - Math.min(...xs)
    }
    expect(span(20)).toBeGreaterThanOrEqual(span(10))
  })

  it('stands a tank right below the boss a step back, clear of the ripples', () => {
    const tanks = full(20, 6).pins.filter((p) => p.role === 'tank')
    const middle = tanks.find((p) => p.x === 50)!
    for (const t of tanks) if (t !== middle) expect(middle.y).toBeGreaterThan(t.y)
  })

  it('never stands two people on top of each other', () => {
    for (const size of [10, 20, 40]) {
      for (const narrow of [false, true]) {
        const { pins } = full(size, rowWidth(size, narrow))
        // A 40 stands closer, with smaller markers.
        const room = size > 20 ? 8 : 12
        for (const a of pins) {
          for (const b of pins) {
            if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(room)
          }
        }
      }
    }
  })

  it('staggers rows of the same width', () => {
    const rows = new Map<string, number[]>()
    for (const p of full(20, 3).pins) {
      if (p.kind !== 'open' || p.role !== 'damage') continue
      const row = p.key.split('-')[1]
      rows.set(row, [...(rows.get(row) ?? []), p.x])
    }
    expect(rows.size).toBe(4)
    expect(rows.get('0')).not.toEqual(rows.get('1'))
    expect(rows.get('0')).toEqual(rows.get('2'))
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

describe('role mix', () => {
  const druid = (role: RaidRole, extra: Partial<SignupWithCharacter> = {}, roles: RaidRole[] = ['tank', 'healer', 'damage']) => {
    const s = signup(role, extra)
    return { ...s, character: { ...s.character, class: 'Druid', roles } }
  }

  it('uses the usual mix until a leader sets one', () => {
    expect(raidComposition({ size: 20, tanks: null, healers: null })).toEqual(composition(20))
    expect(raidComposition({ size: 20, tanks: 2, healers: 6 })).toEqual({ tank: 2, healer: 6, damage: 12 })
  })

  it('takes an extra tank or healer out of damage', () => {
    expect(stepComposition(composition(10), 'healer', 1)).toEqual({ tanks: 2, healers: 4 })
    expect(stepComposition(composition(10), 'tank', -1)).toEqual({ tanks: 1, healers: 3 })
    expect(stepComposition({ tank: 0, healer: 3, damage: 7 }, 'tank', -1)).toBeNull()
    expect(stepComposition({ tank: 2, healer: 8, damage: 0 }, 'healer', 1)).toBeNull()
  })

  it('counts people by the role they play in this raid', () => {
    const team = [signup('tank'), signup('tank'), druid('damage', { role: 'healer' })]
    const summary = teamSummary(10, team, true, { tank: 2, healer: 4, damage: 4 })
    expect(summary.have).toEqual({ tank: 2, healer: 1, damage: 0 })
    expect(summary.open).toEqual({ tank: 0, healer: 3, damage: 4 })
    const { pins } = formation(team, summary.open, 6)
    expect(pins.find((p) => p.kind === 'player' && p.signup.id === team[2].id)?.role).toBe('healer')
  })

  it('offers a reserve who also plays a role when nobody plays it now', () => {
    const warrior = signup('damage', { placement: 'reserve', reserve_order: 1 })
    const boomkin = druid('damage', { placement: 'reserve', reserve_order: 2 }, ['damage'])
    const feral = druid('damage', { placement: 'reserve', reserve_order: 3 }, ['tank', 'damage', 'healer'])
    const list = reserveList([warrior, boomkin, feral])
    expect(firstReserveFor('healer', list)).toBeUndefined()
    expect(firstReserveWhoCould('healer', list)?.id).toBe(feral.id)
    expect(firstReserveWhoCould('damage', list)).toBeUndefined()
  })

  it('switches people only to the roles they picked', () => {
    expect(switchRoles(druid('damage', {}, ['healer', 'damage']))).toEqual(['damage', 'healer'])
    expect(switchRoles(druid('damage', {}, ['damage']))).toEqual(['damage'])
    // A switch made before the roles were narrowed stays on the list.
    expect(switchRoles(druid('damage', { role: 'tank' }, ['damage']))).toEqual(['damage', 'tank'])
  })
})

describe('sceneFor', () => {
  it('picks the scene for each raid size', () => {
    expect(sceneFor(10)).toBe('barrow')
    expect(sceneFor(20)).toBe('hyjal')
    expect(sceneFor(40)).toBe('onyxia')
  })

  it('keeps the plain table for other sizes and while nothing is picked', () => {
    expect(sceneFor(25)).toBeUndefined()
    expect(sceneFor(undefined)).toBeUndefined()
  })
})

describe('main and off tanks', () => {
  const main = signup('tank')
  const off = signup('tank')
  const healer = signup('healer')
  const team = [main, off, healer]

  it('names the main tank and calls the other tanks off tanks', () => {
    const picked = mainTankOf(main.id, team)
    expect(picked).toBe(main.id)
    expect(tankDuty(main, picked)).toBe('main')
    expect(tankDuty(off, picked)).toBe('off')
    expect(tankDuty(healer, picked)).toBeNull()
  })

  it('has no main or off tanks until one is picked', () => {
    expect(mainTankOf(null, team)).toBeNull()
    expect(tankDuty(main, null)).toBeNull()
  })

  it('drops the pick once they leave the team or stop tanking', () => {
    expect(mainTankOf(main.id, [off, healer])).toBeNull()
    expect(mainTankOf(main.id, [{ ...main, role: 'damage' }, off])).toBeNull()
  })
})

describe('teamName and raidName', () => {
  const raid = (instance: string, title: string) => ({ instance, title })
  it('shows the team beside the raid', () => {
    expect(teamName(raid('Barrow Deeps', 'Team A'))).toBe('Team A')
    expect(raidName(raid('Barrow Deeps', 'Team A'))).toBe('Barrow Deeps (Team A)')
  })
  it('leaves out a title that only repeats the raid', () => {
    expect(teamName(raid('Barrow Deeps', 'barrow deeps'))).toBe('')
    expect(teamName(raid('Hyjal Summit', 'Hyjal'))).toBe('')
    expect(teamName(raid("Onyxia's Lair", 'Onyxia'))).toBe('')
    expect(raidName(raid('Hyjal Summit', 'Hyjal'))).toBe('Hyjal Summit')
  })
  it('keeps what was added after the raid name', () => {
    expect(teamName(raid('Barrow Deeps', 'Barrow Deeps - Tentative'))).toBe('Tentative')
  })
  it('only matches whole words', () => {
    expect(teamName(raid('Hyjal Summit', 'Hy'))).toBe('Hy')
  })
})
