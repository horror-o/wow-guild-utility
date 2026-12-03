import { RAID_ROLES } from '../lib/characters'
import type { Character } from '../lib/types'

/** Name, class, role and level in one line, coloured by class. */
export function CharacterBadge({ character: c }: { character: Character }) {
  const role = RAID_ROLES.find((r) => r.value === c.role)?.label ?? c.role
  return (
    <span className="character-badge" data-class={c.class.toLowerCase()}>
      <strong className="class-colour">{c.name}</strong>
      {c.is_main && <span className="badge">Main</span>}
      <span className="meta">
        {c.level} {c.spec ? `${c.spec} ` : ''}
        {c.class} · {role}
      </span>
      {c.ready_for_raids && <span className="badge good">Ready</span>}
    </span>
  )
}
