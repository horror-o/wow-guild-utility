import { describe, expect, it } from 'vitest'
import { isPlaceholder, raidPlaceholderEntries, swapCandidates } from './placeholders'
import type { Character, RaidRole, SignupWithCharacter } from './types'

function reserve(id: string, cls: string, role: RaidRole, answer: SignupWithCharacter['answer'] = 'coming'): SignupWithCharacter {
  const character: Character = {
    id: `c-${id}`,
    owner_id: `p-${id}`,
    name: `${id} Name`,
    class: cls,
    spec: null,
    role,
    roles: [role],
    level: 60,
    is_main: true,
    ready_for_raids: true,
    created_at: '',
  }
  return {
    id,
    raid_id: 'r1',
    character_id: character.id,
    player_id: character.owner_id,
    answer,
    placement: 'reserve',
    role: null,
    reserve_order: 0,
    created_at: '',
    character,
  }
}

describe('raidPlaceholderEntries', () => {
  it('names a placeholder after whoever is pencilled in, a typed name, or its class', () => {
    const entries = raidPlaceholderEntries(
      [
        { id: 'h1', raid_id: 'r1', class: 'Priest', role: 'healer', character_id: null, name: null, created_at: '' },
        { id: 'h2', raid_id: 'r1', class: 'Mage', role: 'damage', character_id: 'kip', name: null, created_at: '' },
        { id: 'h3', raid_id: 'r1', class: 'Rogue', role: 'damage', character_id: null, name: 'Grimbo', created_at: '' },
      ],
      [{ id: 'kip', owner_id: 'p-kip', name: 'Kip Sparkle' }],
    )
    expect(entries.map((e) => e.character.name)).toEqual(['Priest', 'Kip Sparkle', 'Grimbo'])
    expect(entries.every(isPlaceholder)).toBe(true)
    expect(entries[1].player_id).toBe('p-kip')
    expect(entries[0].role).toBe('healer')
  })
})

describe('swapCandidates', () => {
  it('offers the same class first, then anyone who picked the role', () => {
    const druid = reserve('druid', 'Druid', 'tank')
    druid.character.roles = ['tank', 'healer']
    const priest = reserve('priest', 'Priest', 'damage')
    priest.character.roles = ['damage', 'healer']
    const shadow = reserve('shadow', 'Priest', 'damage')
    const list = [druid, reserve('mage', 'Mage', 'damage'), shadow, priest]
    expect(swapCandidates({ class: 'Priest', role: 'healer' }, list).map((s) => s.id)).toEqual(['priest', 'druid'])
  })

  it("leaves out anyone who can't come", () => {
    const list = [reserve('priest', 'Priest', 'healer', 'absent')]
    expect(swapCandidates({ class: 'Priest', role: 'healer' }, list)).toEqual([])
  })
})
