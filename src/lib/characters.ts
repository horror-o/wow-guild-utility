import type { Character, RaidRole } from './types'

/** Each Discord login can add this many characters, to prevent spam. */
export const MAX_CHARACTERS_PER_PLAYER = 4
export const MAX_LEVEL = 60

export const RAID_ROLES: { value: RaidRole; label: string }[] = [
  { value: 'tank', label: 'Tank' },
  { value: 'healer', label: 'Healer' },
  { value: 'damage', label: 'Damage' },
]

export interface CharacterInput {
  name: string
  class: string
  spec: string
  role: RaidRole
  level: number
  ready_for_raids: boolean
}

export type CharacterErrors = Partial<Record<keyof CharacterInput, string>>

/** Tidy what someone typed: trim, and capitalise the first letter like the game does. */
export function normaliseName(raw: string): string {
  const name = raw.trim()
  if (!name) return name
  return name.charAt(0).toLocaleUpperCase() + name.slice(1).toLocaleLowerCase()
}

/**
 * Checks a character before it is saved. The database enforces the same
 * rules, so this exists to give a friendly message instead of an error code.
 */
export function validateCharacter(
  input: CharacterInput,
  existing: Pick<Character, 'id' | 'name'>[],
  editingId?: string,
): CharacterErrors {
  const errors: CharacterErrors = {}
  const name = normaliseName(input.name)

  if (!/^\p{L}{2,12}$/u.test(name)) {
    errors.name = 'Names are 2 to 12 letters, with no spaces or numbers.'
  } else if (
    existing.some((c) => c.id !== editingId && c.name.toLocaleLowerCase() === name.toLocaleLowerCase())
  ) {
    errors.name = 'You already have a character with this name.'
  }

  if (!input.class) errors.class = 'Pick a class.'
  if (!input.role) errors.role = 'Pick a role.'
  if (input.spec.trim().length > 32) errors.spec = 'Keep the spec under 32 characters.'

  if (!Number.isInteger(input.level) || input.level < 1 || input.level > MAX_LEVEL) {
    errors.level = `Level must be between 1 and ${MAX_LEVEL}.`
  }

  return errors
}

export function canAddCharacter(ownedCount: number): boolean {
  return ownedCount < MAX_CHARACTERS_PER_PLAYER
}

/** Turn a database error into something a guild member can act on. */
export function describeSaveError(error: { code?: string; message: string }): string {
  if (error.code === '23505') return 'That character name is already taken in the guild.'
  if (error.message.includes('at most 4 characters')) {
    return `You can have at most ${MAX_CHARACTERS_PER_PLAYER} characters.`
  }
  if (error.code === '42501') return "You don't have permission to do that."
  return error.message
}

/** Main first, then by level, then by name. */
export function sortCharacters<T extends Pick<Character, 'is_main' | 'level' | 'name'>>(list: T[]): T[] {
  return [...list].sort(
    (a, b) => Number(b.is_main) - Number(a.is_main) || b.level - a.level || a.name.localeCompare(b.name),
  )
}
