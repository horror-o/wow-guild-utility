import type { Character, RaidRole } from './types'

/** Each Discord login can add this many characters, to prevent spam. */
export const MAX_CHARACTERS_PER_PLAYER = 4

export const RAID_ROLES: { value: RaidRole; label: string }[] = [
  { value: 'tank', label: 'Tank' },
  { value: 'healer', label: 'Healer' },
  { value: 'damage', label: 'Damage' },
]

export interface Spec {
  name: string
  /** Set when the spec only fills one raid role. */
  role?: RaidRole
}

const damage = (...names: string[]): Spec[] => names.map((name) => ({ name, role: 'damage' }))

/** Talent trees in WoW Forever. */
export const SPECS: Record<string, Spec[]> = {
  Druid: [{ name: 'Balance', role: 'damage' }, { name: 'Feral' }, { name: 'Restoration', role: 'healer' }],
  Hunter: damage('Beast Mastery', 'Marksmanship', 'Survival'),
  Mage: damage('Arcane', 'Fire', 'Frost'),
  Paladin: [
    { name: 'Holy', role: 'healer' },
    { name: 'Protection', role: 'tank' },
    { name: 'Retribution', role: 'damage' },
  ],
  Priest: [
    { name: 'Discipline', role: 'healer' },
    { name: 'Holy', role: 'healer' },
    { name: 'Shadow', role: 'damage' },
  ],
  Rogue: damage('Assassination', 'Combat', 'Subtlety'),
  Shaman: [{ name: 'Elemental', role: 'damage' }, { name: 'Enhancement' }, { name: 'Restoration', role: 'healer' }],
  Warlock: damage('Affliction', 'Demonology', 'Destruction'),
  Warrior: [{ name: 'Arms', role: 'damage' }, { name: 'Fury', role: 'damage' }, { name: 'Protection', role: 'tank' }],
}

export function specsFor(className: string): Spec[] {
  return SPECS[className] ?? []
}

export interface CharacterInput {
  name: string
  class: string
  spec: string
  role: RaidRole
  ready_for_raids: boolean
}

export type CharacterErrors = Partial<Record<keyof CharacterInput, string>>

/** Tidy what someone typed: one space between the names, each capitalised like the game does. */
export function normaliseName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toLocaleUpperCase() + part.slice(1).toLocaleLowerCase())
    .join(' ')
}

/** The first of the two names, for tight spots like the sand table. */
export function firstName(name: string): string {
  return name.split(' ')[0]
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

  const parts = name.split(' ')
  if (parts.length !== 2) {
    errors.name = 'Use a first and last name.'
  } else if (!parts.every((part) => /^\p{L}{2,12}$/u.test(part))) {
    errors.name = 'Each name is 2 to 12 letters.'
  } else if (
    existing.some((c) => c.id !== editingId && c.name.toLocaleLowerCase() === name.toLocaleLowerCase())
  ) {
    errors.name = 'You already have a character with this name.'
  }

  if (!input.class) errors.class = 'Pick a class.'
  if (!input.role) errors.role = 'Pick a role.'
  if (input.spec.trim().length > 32) errors.spec = 'Keep the spec under 32 characters.'

  return errors
}

export function canAddCharacter(ownedCount: number): boolean {
  return ownedCount < MAX_CHARACTERS_PER_PLAYER
}

/** Turn a database error into something a guild member can act on. */
export function describeSaveError(error: { code?: string; message: string }): string {
  if (error.code === '23505') return 'That character name is already taken in the guild.'
  if (error.message.includes('characters_name_check')) return 'Use a first and last name.'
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
