import type { AppRole } from './types'

// These match the row level security rules in the database. The database
// enforces the rules; these functions only decide what the page shows.

export const ROLE_LABELS: Record<AppRole, string> = {
  member: 'Member',
  raider: 'Raider',
  raid_leader: 'Raid leader',
  officer: 'Officer',
  gm: 'GM',
}

/** Raiders, raid leaders, officers and the GM are the regular raiders. Members are pugs. */
export function isRaider(role: AppRole | undefined): boolean {
  return role !== undefined && role !== 'member'
}

/** Only regular raiders fill in availability. */
export function canFillAvailability(role: AppRole | undefined): boolean {
  return isRaider(role)
}

export function isOfficer(role: AppRole | undefined): boolean {
  return role === 'officer' || role === 'gm'
}

/** Raid leaders, officers and the GM see the full roster and availability. */
export function canViewRoster(role: AppRole | undefined): boolean {
  return role === 'raid_leader' || isOfficer(role)
}

/** Only the GM and officers see private player notes and the data download. */
export function canViewNotes(role: AppRole | undefined): boolean {
  return isOfficer(role)
}

/** Which roles `actor` may hand out. The GM and officers can set any role. */
export function assignableRoles(actor: AppRole | undefined): AppRole[] {
  return isOfficer(actor) ? ['member', 'raider', 'raid_leader', 'officer', 'gm'] : []
}

/** Raid leaders, officers and the GM put people in teams and order the reserves. */
export function canManageTeams(role: AppRole | undefined): boolean {
  return canViewRoster(role)
}

/** Only the GM and officers schedule, move and cancel raids. */
export function canManageRaids(role: AppRole | undefined): boolean {
  return isOfficer(role)
}

/** Only the GM and officers make raid plans. */
export function canPlanRaids(role: AppRole | undefined): boolean {
  return isOfficer(role)
}
