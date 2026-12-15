import { describe, expect, it } from 'vitest'
import { isPlaceholder } from './placeholders'
import { candidates, classesFor, copyName, lastChanged, placeholderRole, planSummary, planTeam, storedRole } from './plans'
import { composition } from './raids'
import type { Character, RaidPlanSlot, RaidRole } from './types'

function character(id: string, owner: string, cls: string, role: RaidRole, extra: Partial<Character> = {}): Character {
  return {
    id,
    owner_id: owner,
    name: `${id} Name`,
    class: cls,
    spec: null,
    role,
    roles: [role],
    level: 60,
    is_main: true,
    ready_for_raids: true,
    created_at: '',
    ...extra,
  }
}

function slot(id: string, extra: Partial<RaidPlanSlot>): RaidPlanSlot {
  return { id, plan_id: 'plan', character_id: null, class: null, role: null, name: null, created_at: '', ...extra }
}

const grim = character('Grim', 'p1', 'Warrior', 'tank')
const ash = character('Ash', 'p1', 'Priest', 'healer', { is_main: false })
const bex = character('Bex', 'p2', 'Druid', 'tank', { roles: ['tank', 'healer'] })
const kip = character('Kip', 'p3', 'Mage', 'damage', { ready_for_raids: false })
const juno = character('Juno', 'p4', 'Mage', 'damage')
const all = [grim, ash, bex, kip, juno]
const byId = new Map(all.map((c) => [c.id, c]))

describe('planTeam', () => {
  it('turns characters and placeholders into team entries', () => {
    const team = planTeam(
      [slot('s1', { character_id: 'Grim' }), slot('s2', { class: 'Rogue', role: 'damage' }), slot('s3', { character_id: 'Bex', role: 'healer' })],
      byId,
    )
    expect(team.map((s) => s.character.name)).toEqual(['Grim Name', 'Rogue', 'Bex Name'])
    expect(team.map(isPlaceholder)).toEqual([false, true, false])
    expect(team[0].player_id).toBe('p1')
    expect(team[1].player_id).toBe('')
    expect(team[2].role).toBe('healer')
  })

  it('shows a placeholder by its typed name', () => {
    const [entry] = planTeam([slot('s1', { class: 'Rogue', role: 'damage', name: 'Stabbo' })], byId)
    expect(entry.character.name).toBe('Stabbo')
    expect(isPlaceholder(entry)).toBe(true)
  })

  it('leaves out places whose character has gone', () => {
    expect(planTeam([slot('s1', { character_id: 'Gone' })], byId)).toEqual([])
  })
})

describe('planSummary', () => {
  it('flags someone in the plan on two characters', () => {
    const team = planTeam([slot('s1', { character_id: 'Grim' }), slot('s2', { character_id: 'Ash' })], byId)
    const summary = planSummary({ size: 10, leader_character_id: 'Grim' }, team, composition(10), () => 'Horror')
    expect(summary.issues).toContain('Horror is in twice')
    expect(summary.issues).not.toContain('No raid leader yet')
  })

  it('wants a leader who is in the plan', () => {
    const team = planTeam([slot('s1', { character_id: 'Bex' })], byId)
    const summary = planSummary({ size: 10, leader_character_id: 'Grim' }, team, composition(10), () => '')
    expect(summary.issues).toContain('No raid leader yet')
  })
})

describe('candidates', () => {
  const team = planTeam([slot('s1', { character_id: 'Grim' })], byId)

  it('leaves out everyone already in, alts included', () => {
    const { plays } = candidates(all, team, null)
    expect(plays.map((c) => c.id)).not.toContain('Ash')
    expect(plays.map((c) => c.id)).not.toContain('Grim')
  })

  it('puts raid ready characters first', () => {
    const { plays } = candidates(all, team, 'damage')
    expect(plays.map((c) => c.id)).toEqual(['Juno', 'Kip'])
  })

  it('lists characters who also play the role', () => {
    const { plays, could } = candidates(all, team, 'healer')
    expect(plays).toEqual([])
    expect(could.map((c) => c.id)).toEqual(['Bex'])
  })

  it('leaves out characters whose class could but who did not pick it', () => {
    const bear = character('Bear', 'p5', 'Druid', 'tank')
    expect(candidates([bear], [], 'healer').could).toEqual([])
  })
})

describe('placeholders', () => {
  it('lists the classes that can fill a role', () => {
    expect(classesFor('tank', ['Druid', 'Mage', 'Paladin', 'Warrior'])).toEqual(['Druid', 'Paladin', 'Warrior'])
  })

  it('takes the first open role the class can fill', () => {
    expect(placeholderRole('Druid', { tank: 0, healer: 2, damage: 1 })).toBe('healer')
    expect(placeholderRole('Warrior', { tank: 1, healer: 0, damage: 0 })).toBe('tank')
    expect(placeholderRole('Priest', { tank: 1, healer: 0, damage: 0 })).toBe('damage')
    expect(placeholderRole('Mage', { tank: 0, healer: 0, damage: 0 })).toBe('damage')
  })
})

describe('storedRole', () => {
  it("stores nothing for the character's own role", () => {
    expect(storedRole(grim, 'tank')).toBeNull()
    expect(storedRole(grim, 'damage')).toBe('damage')
  })
})

describe('copyName', () => {
  it('keeps within 40 letters', () => {
    expect(copyName('Team A')).toBe('Team A copy')
    expect(copyName('x'.repeat(40))).toHaveLength(40)
  })
})

describe('lastChanged', () => {
  it('picks the plan changed most recently', () => {
    const plans = [
      { id: 'a', updated_at: '2026-12-04T10:00:00Z' },
      { id: 'b', updated_at: '2026-12-05T09:00:00Z' },
      { id: 'c', updated_at: '2026-12-03T22:00:00Z' },
    ]
    expect(lastChanged(plans)?.id).toBe('b')
  })

  it('has nothing to pick with no plans', () => {
    expect(lastChanged([])).toBeUndefined()
  })
})
