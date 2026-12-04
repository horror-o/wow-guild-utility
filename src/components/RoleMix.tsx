import { stepComposition } from '../lib/raids'
import type { RaidRole } from '../lib/types'
import { RoleIcon } from './Icons'

const ROLE_PLURAL = { tank: 'tanks', healer: 'healers', damage: 'damage' } as const

/** Tanks and healers wanted, with minus and plus. Damage fills the rest. */
export function RoleMix({
  want,
  custom,
  busy,
  onChange,
}: {
  want: Record<RaidRole, number>
  custom: boolean
  busy: boolean
  onChange: (mix: { tanks: number; healers: number } | null) => void
}) {
  return (
    <div className="role-mix" role="group" aria-label="Roles wanted">
      {(['tank', 'healer'] as const).map((role) => {
        const fewer = stepComposition(want, role, -1)
        const more = stepComposition(want, role, 1)
        return (
          <span key={role} className="role-mix-part">
            <RoleIcon role={role} size={15} />
            <button
              type="button"
              className="step"
              aria-label={`Fewer ${ROLE_PLURAL[role]}`}
              disabled={busy || !fewer}
              onClick={() => fewer && onChange(fewer)}
            >
              −
            </button>
            <span className="n">
              {want[role]}
              <span className="visually-hidden"> {ROLE_PLURAL[role]}</span>
            </span>
            <button
              type="button"
              className="step"
              aria-label={`More ${ROLE_PLURAL[role]}`}
              disabled={busy || !more}
              onClick={() => more && onChange(more)}
            >
              +
            </button>
          </span>
        )
      })}
      <span className="role-mix-part">
        <RoleIcon role="damage" size={15} />
        <span className="n">
          {want.damage}
          <span className="visually-hidden"> damage</span>
        </span>
      </span>
      {custom && (
        <button type="button" className="link-button" disabled={busy} onClick={() => onChange(null)}>
          Reset
        </button>
      )}
    </div>
  )
}
