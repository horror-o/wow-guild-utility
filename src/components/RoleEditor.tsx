import { ROLE_WORDS, classRoles, rolesOf, specsFor, withMainRole, withOtherRole, withSpec, type RoleSetup } from '../lib/characters'
import type { Character } from '../lib/types'
import { classKey } from '../lib/icons'
import { RoleIcon } from './Icons'
import { RoleSwitch } from './RoleSwitch'
import { Token } from './Token'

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
          <RoleSwitch
            label={`Main role for ${c.name}`}
            roles={can}
            role={c.role}
            busy={busy}
            onRole={(r) => onChange(withMainRole(c, r))}
          />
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
                  {ROLE_WORDS[r].label}
                </button>
              ))}
            </div>
          </div>
        </>
      ) : (
        <span className="role-editor-only">
          <RoleIcon role={c.role} size={14} />
          {ROLE_WORDS[c.role].label} only
        </span>
      )}
    </li>
  )
}
