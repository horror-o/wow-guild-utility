import type { Character, RaidRole } from './types'

/** Each Discord login can add this many characters, to prevent spam. */
const MAX_CHARACTERS_PER_PLAYER = 4

export const RAID_ROLES: RaidRole[] = ['tank', 'healer', 'damage']

/** How the site names each role: on a button, as in "healer wanted", and for several. */
export const ROLE_WORDS: Record<RaidRole, { label: string; noun: string; plural: string }> = {
  tank: { label: 'Tank', noun: 'tank', plural: 'tanks' },
  healer: { label: 'Healer', noun: 'healer', plural: 'healers' },
  damage: { label: 'Damage', noun: 'damage dealer', plural: 'damage dealers' },
}

/** The choices for showing one role at a time. */
export type RoleView = 'all' | RaidRole
export const ROLE_VIEWS: { value: RoleView; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'tank', label: 'Tanks' },
  { value: 'healer', label: 'Healers' },
  { value: 'damage', label: 'Damage' },
]

export interface Spec {
  name: string
  /** The raid roles the spec can fill. */
  roles: RaidRole[]
}

const spec = (name: string, ...roles: RaidRole[]): Spec => ({ name, roles })
const damage = (...names: string[]): Spec[] => names.map((name) => spec(name, 'damage'))

/** Talent trees in WoW Forever. */
const SPECS: Record<string, Spec[]> = {
  Druid: [spec('Balance', 'damage'), spec('Feral', 'tank', 'damage'), spec('Restoration', 'healer')],
  Hunter: damage('Beast Mastery', 'Marksmanship', 'Survival'),
  Mage: damage('Arcane', 'Fire', 'Frost'),
  Paladin: [spec('Holy', 'healer'), spec('Protection', 'tank'), spec('Retribution', 'damage')],
  Priest: [spec('Discipline', 'healer'), spec('Holy', 'healer'), spec('Shadow', 'damage')],
  Rogue: damage('Assassination', 'Combat', 'Subtlety'),
  // Shamans don't tank in this guild.
  Shaman: [spec('Elemental', 'damage'), spec('Enhancement', 'damage'), spec('Restoration', 'healer')],
  Warlock: damage('Affliction', 'Demonology', 'Destruction'),
  Warrior: [spec('Arms', 'damage'), spec('Fury', 'damage'), spec('Protection', 'tank')],
}

export function specsFor(className: string): Spec[] {
  return SPECS[className] ?? []
}

/** A character can play more than one spec. They're saved together as "Holy/Protection". */
const SPEC_JOIN = '/'

/** The specs saved on a character. None means any spec. */
export function specList(spec: string | null): string[] {
  return (spec ?? '')
    .split(SPEC_JOIN)
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * Saves picked specs in the class's usual order, ones the class doesn't list
 * last. Picking every spec the class has is the same as any spec.
 */
export function joinSpecs(className: string, names: string[]): string {
  const known = specsFor(className).map((s) => s.name)
  const picked = [...known.filter((n) => names.includes(n)), ...names.filter((n) => !known.includes(n))]
  const unique = [...new Set(picked)]
  if (known.length > 0 && unique.length === known.length && known.every((n) => unique.includes(n))) return ''
  return unique.join(SPEC_JOIN)
}

/** The roles a class can fill, narrowed to the picked specs. */
export function rolesFor(className: string, specName: string): RaidRole[] {
  const specs = specsFor(className)
  const names = specList(specName)
  const chosen = specs.filter((s) => names.includes(s.name))
  const possible = new Set((chosen.length > 0 ? chosen : specs).flatMap((s) => s.roles))
  return RAID_ROLES.filter((role) => specs.length === 0 || possible.has(role))
}

/** The roles a class can play with any spec. */
export function classRoles(className: string): RaidRole[] {
  return rolesFor(className, '')
}

/** Every role a character's player is happy to play on it, main role first. */
export function rolesOf(c: Pick<Character, 'role' | 'roles'>): RaidRole[] {
  const picked = new Set<RaidRole>(c.roles ?? [])
  return [c.role, ...RAID_ROLES.filter((r) => r !== c.role && picked.has(r))]
}

export interface CharacterInput {
  name: string
  class: string
  spec: string
  /** The main role. */
  role: RaidRole
  /** Every role picked, the main role included. */
  roles: RaidRole[]
  ready_for_raids: boolean
}

/** Keeps the picked roles to ones the class can play, with the main role among them, in the usual order. */
export function tidyRoles(className: string, main: RaidRole, picked: RaidRole[]): RaidRole[] {
  const can = classRoles(className)
  return RAID_ROLES.filter((r) => r === main || (picked.includes(r) && can.includes(r)))
}

export type RoleSetup = Pick<Character, 'class' | 'spec' | 'role' | 'roles'>

/**
 * An officer moving a character to a new main role. The old main role stays as
 * one they also play, and the spec changes to one that fills the new role when
 * the current spec can't.
 */
export function withMainRole(c: RoleSetup, role: RaidRole): RoleSetup {
  if (!classRoles(c.class).includes(role)) return c
  const spec = c.spec ?? ''
  const fits = rolesFor(c.class, spec).includes(role) || !specsFor(c.class).some((s) => specList(spec).includes(s.name))
  const nextSpec = fits ? c.spec : (specsFor(c.class).find((s) => s.roles.includes(role))?.name ?? c.spec)
  return { ...c, spec: nextSpec, role, roles: tidyRoles(c.class, role, [...rolesOf(c), role]) }
}

/** Turns one of the other roles on or off. The main role always stays. */
export function withOtherRole(c: RoleSetup, role: RaidRole, on: boolean): RoleSetup {
  const current = rolesOf(c)
  return { ...c, roles: tidyRoles(c.class, c.role, on ? [...current, role] : current.filter((r) => r !== role)) }
}

/** A new spec keeps the main role when the spec can fill it, otherwise takes the spec's first role. */
export function withSpec(c: RoleSetup, spec: string): RoleSetup {
  const allowed = rolesFor(c.class, spec)
  const role = allowed.includes(c.role) ? c.role : allowed[0]
  return { ...c, spec, role, roles: tidyRoles(c.class, role, [...rolesOf(c), role]) }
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
  else if (!rolesFor(input.class, input.spec).includes(input.role)) errors.role = specList(input.spec).length > 1 ? "Those specs can't fill this role." : "That spec can't fill this role."
  else if (input.roles.some((r) => !classRoles(input.class).includes(r))) errors.roles = "That class can't fill every role picked."
  if (input.spec.trim().length > 32) errors.spec = 'Keep the spec to 32 characters or fewer.'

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
