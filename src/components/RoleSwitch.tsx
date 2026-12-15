import { ROLE_WORDS } from '../lib/characters'
import type { RaidRole } from '../lib/types'
import { RoleIcon } from './Icons'
import { Segmented } from './Segmented'

/** Buttons to pick the role played from `roles`, or just the role's name when there is no choice. */
export function RoleSwitch({
  label,
  roles,
  role,
  busy,
  onRole,
}: {
  label: string
  roles: RaidRole[]
  role: RaidRole
  busy: boolean
  onRole: (role: RaidRole) => void
}) {
  if (roles.length < 2) return ROLE_WORDS[role].label
  const options = roles.map((r) => ({
    value: r,
    label: (
      <>
        <RoleIcon role={r} size={14} />
        {ROLE_WORDS[r].label}
      </>
    ),
  }))
  return <Segmented className="small" label={label} options={options} value={role} busy={busy} onChange={onRole} />
}
