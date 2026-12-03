import { describe, expect, it } from 'vitest'
import {
  canAddCharacter,
  describeSaveError,
  normaliseName,
  sortCharacters,
  validateCharacter,
  type CharacterInput,
} from './characters'

const valid: CharacterInput = {
  name: 'Grimtusk',
  class: 'Warrior',
  spec: 'Protection',
  role: 'tank',
  level: 60,
  ready_for_raids: true,
}

describe('normaliseName', () => {
  it('trims and capitalises like the game', () => {
    expect(normaliseName('  gRIMTUSK ')).toBe('Grimtusk')
  })
  it('keeps accented letters', () => {
    expect(normaliseName('éowyn')).toBe('Éowyn')
  })
})

describe('validateCharacter', () => {
  it('accepts a normal character', () => {
    expect(validateCharacter(valid, [])).toEqual({})
  })

  it.each(['A', 'Waytoolongname', 'Grim Tusk', 'Grim2'])('rejects the name %s', (name) => {
    expect(validateCharacter({ ...valid, name }, []).name).toBeDefined()
  })

  it('rejects a name the player already has, ignoring case', () => {
    const errors = validateCharacter({ ...valid, name: 'grimtusk' }, [{ id: 'a', name: 'Grimtusk' }])
    expect(errors.name).toMatch(/already have/)
  })

  it('allows keeping the same name while editing', () => {
    expect(validateCharacter(valid, [{ id: 'a', name: 'Grimtusk' }], 'a')).toEqual({})
  })

  it.each([0, 61, 59.5])('rejects level %s', (level) => {
    expect(validateCharacter({ ...valid, level }, []).level).toBeDefined()
  })

  it('needs a class', () => {
    expect(validateCharacter({ ...valid, class: '' }, []).class).toBeDefined()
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
