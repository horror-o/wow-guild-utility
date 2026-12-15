import { RAID_ROLES, classRoles, rolesOf, specsFor, withMainRole, withOtherRole, withSpec, type RoleSetup } from '../lib/characters'
import type { Character, RaidRole } from '../lib/types'
import { classKey } from '../lib/icons'
import { RoleIcon } from './Icons'
import { Token } from './Token'

const LABEL = Object.fromEntries(RAID_ROLES.map((r) => [r.value, r.label])) as Record<RaidRole, string>

/** Officers set a character's spec, main role and other roles, limited to what the class can do. */
export function RoleEditor({
  character: c,
  busy,
  onChange,
}: {
  character: Character
  busy: boolean
  onChange: (next: RoleSetup) => void
}) {
  const can = classRoles(c.class)
  const specs = specsFor(c.class)
  const played = rolesOf(c)
  const others = can.filter((r) => r !== c.role)
  return (
    <li className="role-editor" data-class={classKey(c.class)}>
      <span className="role-editor-name">
        <Token className={c.class} size="small" />
        <strong>{c.name}</strong>
      </span>
      {specs.length > 0 ? (
        <select
          aria-label={`Spec for ${c.name}`}
          value={c.spec ?? ''}
          disabled={busy}
          onChange={(e) => onChange(withSpec(c, e.target.value))}
        >
          <option value="">Any spec</option>
          {c.spec && !specs.some((s) => s.name === c.spec) && <option value={c.spec}>{c.spec}</option>}
          {specs.map((s) => (
            <option key={s.name} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>
      ) : (
        <span className="meta">{c.spec}</span>
      )}
      {can.length > 1 ? (
        <>
          <div className="segmented small" role="group" aria-label={`Main role for ${c.name}`}>
            {can.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={c.role === r}
                disabled={busy}
                onClick={() => c.role !== r && onChange(withMainRole(c, r))}
              >
                <RoleIcon role={r} size={14} />
                {LABEL[r]}
              </button>
            ))}
          </div>
          <div className="role-editor-also">
            <span className="tag">ALSO</span>
            <div className="segmented small" role="group" aria-label={`${c.name} also plays`}>
              {others.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={played.includes(r)}
                  disabled={busy}
                  onClick={() => onChange(withOtherRole(c, r, !played.includes(r)))}
                >
                  <RoleIcon role={r} size={14} />
                  {LABEL[r]}
                </button>
              ))}
            </div>
          </div>
        </>
      ) : (
        <span className="role-editor-only">
          <RoleIcon role={c.role} size={14} />
          {LABEL[c.role]} only
        </span>
      )}
    </li>
  )
}
