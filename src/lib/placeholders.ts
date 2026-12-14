import { rolesOf } from './characters'
import { classRoles } from './raids'
import type { Character, RaidPlaceholder, RaidRole, SignupWithCharacter } from './types'

type Pencilled = Pick<Character, 'id' | 'owner_id' | 'name'>

/**
 * A placeholder as a team entry, so the sand table and the role counts treat it
 * like anyone else. It is named after the character pencilled in for it, the
 * name a leader typed, or its class. Its character_id is empty, which is how it
 * is told apart.
 */
export function placeholderEntry(
  p: { id: string; raid_id: string; class: string; role: RaidRole; created_at: string; name?: string | null },
  pencilled?: Pencilled,
): SignupWithCharacter {
  return {
    id: p.id,
    raid_id: p.raid_id,
    character_id: '',
    player_id: pencilled?.owner_id ?? '',
    answer: 'coming',
    placement: 'team',
    role: p.role,
    reserve_order: 0,
    created_at: p.created_at,
    character: {
      id: pencilled?.id ?? '',
      owner_id: pencilled?.owner_id ?? '',
      name: pencilled?.name ?? p.name ?? p.class,
      class: p.class,
      spec: null,
      role: p.role,
      roles: classRoles(p.class),
      level: 60,
      is_main: false,
      ready_for_raids: false,
      created_at: p.created_at,
    },
  }
}

export function isPlaceholder(entry: Pick<SignupWithCharacter, 'character_id'>): boolean {
  return entry.character_id === ''
}

/** A raid's placeholders as team entries, with the names of anyone pencilled in. */
export function raidPlaceholderEntries(placeholders: RaidPlaceholder[], characters: Pencilled[]): SignupWithCharacter[] {
  const byId = new Map(characters.map((c) => [c.id, c]))
  return placeholders.map((p) =>
    placeholderEntry(p, p.character_id ? byId.get(p.character_id) : undefined),
  )
}

/** Reserves who could take a placeholder's place: its class first, then anyone else who picked the role. */
export function swapCandidates(
  placeholder: { class: string; role: RaidRole },
  reserves: SignupWithCharacter[],
): SignupWithCharacter[] {
  const can = reserves.filter((s) => s.answer !== 'absent' && rolesOf(s.character).includes(placeholder.role))
  return [
    ...can.filter((s) => s.character.class === placeholder.class),
    ...can.filter((s) => s.character.class !== placeholder.class),
  ]
}
