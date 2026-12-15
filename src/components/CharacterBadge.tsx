import { ROLE_WORDS, rolesOf } from '../lib/characters'
import { classKey } from '../lib/icons'
import type { Character } from '../lib/types'
import { RoleIcon } from './Icons'
import { Token } from './Token'

/** Medallion, name in the class colour, then spec, class and roles, main role first. */
export function CharacterBadge({ character: c }: { character: Character }) {
  const [main, ...others] = rolesOf(c)
  const also = others.map((r) => ROLE_WORDS[r].label.toLowerCase()).join(' and ')
  const roles = others.length > 0 ? `${ROLE_WORDS[main].label}, also ${also}` : ROLE_WORDS[main].label
  return (
    <span className="character-badge" data-class={classKey(c.class)}>
      <Token className={c.class} size="medium" />
      <strong>{c.name}</strong>
      <span className="meta">
        {c.spec ? `${c.spec} ` : ''}
        {c.class}
      </span>
      <span className="meta roles" title={roles}>
        <RoleIcon role={main} size={14} />
        {others.map((r) => (
          <span key={r} className="also">
            <RoleIcon role={r} size={12} />
          </span>
        ))}
        <span className="visually-hidden">{roles}</span>
      </span>
      {c.is_main && <span className="tag">MAIN</span>}
      {c.ready_for_raids && <span className="tag good">RAID READY</span>}
    </span>
  )
}
