import { describe, expect, it } from 'vitest'
import {
  canAddCharacter,
  classRoles,
  describeSaveError,
  firstName,
  joinSpecs,
  normaliseName,
  rolesFor,
  rolesOf,
  specList,
  specsFor,
  tidyRoles,
  sortCharacters,
  validateCharacter,
  withMainRole,
  withOtherRole,
  withSpec,
  type CharacterInput,
} from './characters'

const valid: CharacterInput = {
  name: 'Grimtusk Ashborn',
  class: 'Warrior',
  spec: 'Protection',
  role: 'tank',
  roles: ['tank'],
  ready_for_raids: true,
}

describe('normaliseName', () => {
  it('trims and capitalises both names like the game', () => {
    expect(normaliseName('  gRIMTUSK   ashBORN ')).toBe('Grimtusk Ashborn')
  })
  it('keeps accented letters', () => {
    expect(normaliseName('éowyn öst')).toBe('Éowyn Öst')
  })
  it('gives the first name for the sand table', () => {
    expect(firstName('Grimtusk Ashborn')).toBe('Grimtusk')
  })
})

describe('validateCharacter', () => {
  it('accepts a normal character', () => {
    expect(validateCharacter(valid, [])).toEqual({})
  })

  it('capitalises before checking', () => {
    expect(validateCharacter({ ...valid, name: 'grimtusk ashborn' }, [])).toEqual({})
  })

  it.each(['Grimtusk', 'A Ashborn', 'Grimtusk Waytoolongname', 'Grim Tusk Ash', 'Grim2 Ashborn', "Zul'jin Ash"])(
    'rejects the name %s',
    (name) => {
      expect(validateCharacter({ ...valid, name }, []).name).toBeDefined()
    },
  )

  it('rejects a name the player already has, ignoring case', () => {
    const errors = validateCharacter({ ...valid, name: 'grimtusk ashborn' }, [{ id: 'a', name: 'Grimtusk Ashborn' }])
    expect(errors.name).toMatch(/already have/)
  })

  it('allows keeping the same name while editing', () => {
    expect(validateCharacter(valid, [{ id: 'a', name: 'Grimtusk Ashborn' }], 'a')).toEqual({})
  })

  it('refuses a role the spec cannot fill', () => {
    expect(validateCharacter({ ...valid, class: 'Mage', spec: 'Frost', role: 'tank' }, []).role).toBeDefined()
    expect(validateCharacter({ ...valid, class: 'Mage', spec: 'Frost', role: 'damage', roles: ['damage'] }, [])).toEqual({})
  })

  it('needs a class', () => {
    expect(validateCharacter({ ...valid, class: '' }, []).class).toBeDefined()
  })
})

describe('specsFor', () => {
  it('lists three talent trees for every class', () => {
    for (const name of ['Druid', 'Hunter', 'Mage', 'Paladin', 'Priest', 'Rogue', 'Shaman', 'Warlock', 'Warrior']) {
      expect(specsFor(name)).toHaveLength(3)
    }
  })
  it('knows the roles each spec can fill', () => {
    expect(rolesFor('Mage', '')).toEqual(['damage'])
    expect(rolesFor('Warlock', 'Destruction')).toEqual(['damage'])
    expect(rolesFor('Druid', '')).toEqual(['tank', 'healer', 'damage'])
    expect(rolesFor('Druid', 'Feral')).toEqual(['tank', 'damage'])
    expect(rolesFor('Paladin', 'Holy')).toEqual(['healer'])
    expect(rolesFor('Priest', '')).toEqual(['healer', 'damage'])
  })
  it('allows any role for a class added later', () => {
    expect(rolesFor('Monk', '')).toEqual(['tank', 'healer', 'damage'])
  })
  it('has nothing for a class added later', () => {
    expect(specsFor('Monk')).toEqual([])
  })
})

describe('shamans', () => {
  it('never tank', () => {
    expect(classRoles('Shaman')).toEqual(['healer', 'damage'])
    expect(rolesFor('Shaman', 'Enhancement')).toEqual(['damage'])
    expect(withMainRole({ class: 'Shaman', spec: 'Enhancement', role: 'damage', roles: ['damage'] }, 'tank').role).toBe('damage')
  })
})

describe('officers changing roles', () => {
  const fury = { class: 'Warrior', spec: 'Fury', role: 'damage' as const, roles: ['damage' as const] }

  it('moves to a spec that fills the new main role, keeping the old role as another', () => {
    expect(withMainRole(fury, 'tank')).toEqual({ class: 'Warrior', spec: 'Protection', role: 'tank', roles: ['tank', 'damage'] })
  })
  it('keeps the spec when it already fills the role', () => {
    const feral = { class: 'Druid', spec: 'Feral', role: 'damage' as const, roles: ['damage' as const] }
    expect(withMainRole(feral, 'tank').spec).toBe('Feral')
  })
  it('refuses a role the class cannot fill', () => {
    expect(withMainRole({ ...fury, class: 'Mage', spec: 'Frost' }, 'healer').role).toBe('damage')
  })
  it('turns other roles on and off but never the main one', () => {
    const druid = { class: 'Druid', spec: 'Restoration', role: 'healer' as const, roles: ['healer' as const] }
    expect(withOtherRole(druid, 'tank', true).roles).toEqual(['tank', 'healer'])
    expect(withOtherRole({ ...druid, roles: ['tank', 'healer'] }, 'tank', false).roles).toEqual(['healer'])
    expect(withOtherRole(druid, 'healer', false).roles).toEqual(['healer'])
  })
  it('takes the first role of a new spec that cannot fill the main role', () => {
    expect(withSpec({ class: 'Priest', spec: 'Holy', role: 'healer', roles: ['healer'] }, 'Shadow')).toEqual({
      class: 'Priest',
      spec: 'Shadow',
      role: 'damage',
      roles: ['healer', 'damage'],
    })
  })
})

describe('several specs', () => {
  it('saves picked specs in the usual order', () => {
    expect(joinSpecs('Paladin', ['Retribution', 'Holy'])).toBe('Holy/Retribution')
    expect(specList('Holy/Retribution')).toEqual(['Holy', 'Retribution'])
    expect(specList(null)).toEqual([])
  })
  it('treats every spec as any spec', () => {
    expect(joinSpecs('Shaman', ['Restoration', 'Elemental', 'Enhancement'])).toBe('')
    expect(joinSpecs('Shaman', [])).toBe('')
  })
  it('keeps a spec the class does not list', () => {
    expect(joinSpecs('Mage', ['Frostfire', 'Frost'])).toBe('Frost/Frostfire')
  })
  it('lets any picked spec fill a role', () => {
    expect(rolesFor('Paladin', 'Holy/Retribution')).toEqual(['healer', 'damage'])
    expect(validateCharacter({ ...valid, class: 'Paladin', spec: 'Holy/Retribution', role: 'tank', roles: ['tank'] }, []).role).toBe(
      "Those specs can't fill this role.",
    )
  })
  it('moves officers off picked specs that cannot fill the new main role', () => {
    const paladin = { class: 'Paladin', spec: 'Holy/Retribution', role: 'healer' as const, roles: ['healer' as const] }
    expect(withMainRole(paladin, 'damage').spec).toBe('Holy/Retribution')
    expect(withMainRole(paladin, 'tank').spec).toBe('Protection')
  })
})

describe('canAddCharacter', () => {
  it('allows up to 4 characters', () => {
    expect(canAddCharacter(3)).toBe(true)
    expect(canAddCharacter(4)).toBe(false)
  })
})

describe('describeSaveError', () => {
  it('explains a taken name', () => {
    expect(describeSaveError({ code: '23505', message: 'duplicate key' })).toMatch(/already taken/)
  })
  it('explains a one-part name', () => {
    expect(
      describeSaveError({ code: '23514', message: 'violates check constraint "characters_name_check"' }),
    ).toMatch(/first and last/)
  })
  it('explains the character limit', () => {
    expect(describeSaveError({ code: '23514', message: 'A player can have at most 4 characters' })).toMatch(
      /at most 4/,
    )
  })
})

describe('sortCharacters', () => {
  it('puts the main first, then higher levels', () => {
    const sorted = sortCharacters([
      { name: 'Alt', level: 60, is_main: false },
      { name: 'Low', level: 20, is_main: false },
      { name: 'Main', level: 55, is_main: true },
    ])
    expect(sorted.map((c) => c.name)).toEqual(['Main', 'Alt', 'Low'])
  })
})

describe('more than one role', () => {
  it('lists the main role first, then the others in the usual order', () => {
    expect(rolesOf({ role: 'damage', roles: ['damage', 'healer', 'tank'] })).toEqual(['damage', 'tank', 'healer'])
    expect(rolesOf({ role: 'healer', roles: [] })).toEqual(['healer'])
  })
  it('keeps only roles the class can play, with the main role among them', () => {
    expect(tidyRoles('Druid', 'healer', ['tank', 'tank'])).toEqual(['tank', 'healer'])
    expect(tidyRoles('Warrior', 'tank', ['healer', 'damage'])).toEqual(['tank', 'damage'])
    expect(tidyRoles('Mage', 'damage', ['tank', 'healer'])).toEqual(['damage'])
  })
  it("won't save a role the class can't play", () => {
    expect(validateCharacter({ ...valid, roles: ['tank', 'healer'] }, []).roles).toBeDefined()
    expect(validateCharacter({ ...valid, roles: ['tank', 'damage'] }, [])).toEqual({})
  })
})
