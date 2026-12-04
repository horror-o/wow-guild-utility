import { RAID_ROLES } from '../lib/characters'
import { classKey } from '../lib/icons'
import type { Character } from '../lib/types'
import { RoleIcon } from './Icons'
import { Token } from './Token'

/** Medallion, name in the class colour, then level, spec, class and role. */
export function CharacterBadge({ character: c }: { character: Character }) {
  const role = RAID_ROLES.find((r) => r.value === c.role)?.label ?? c.role
  return (
    <span className="character-badge" data-class={classKey(c.class)}>
      <Token className={c.class} size="medium" />
      <strong>{c.name}</strong>
      <span className="meta">
        {c.level} {c.spec ? `${c.spec} ` : ''}
        {c.class}
      </span>
      <span className="meta" title={role}>
        <RoleIcon role={c.role} size={14} /> <span className="visually-hidden">{role}</span>
      </span>
      {c.is_main && <span className="tag">MAIN</span>}
      {c.ready_for_raids && <span className="tag good">RAID READY</span>}
    </span>
  )
}
