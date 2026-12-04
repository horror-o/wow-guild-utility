import { RAID_ROLES, rolesOf } from '../lib/characters'
import { classKey } from '../lib/icons'
import type { Character } from '../lib/types'
import { RoleIcon } from './Icons'
import { Token } from './Token'

/** Medallion, name in the class colour, then spec, class and roles, main role first. */
export function CharacterBadge({ character: c }: { character: Character }) {
  const [main, ...others] = rolesOf(c).map((value) => ({ value, label: RAID_ROLES.find((r) => r.value === value)!.label }))
  const roles = others.length > 0 ? `${main.label}, also ${others.map((r) => r.label.toLowerCase()).join(' and ')}` : main.label
  return (
    <span className="character-badge" data-class={classKey(c.class)}>
      <Token className={c.class} size="medium" />
      <strong>{c.name}</strong>
      <span className="meta">
        {c.spec ? `${c.spec} ` : ''}
        {c.class}
      </span>
      <span className="meta roles" title={roles}>
        <RoleIcon role={main.value} size={14} />
        {others.map((r) => (
          <span key={r.value} className="also">
            <RoleIcon role={r.value} size={12} />
          </span>
        ))}
        <span className="visually-hidden">{roles}</span>
      </span>
      {c.is_main && <span className="tag">MAIN</span>}
      {c.ready_for_raids && <span className="tag good">RAID READY</span>}
    </span>
  )
}
