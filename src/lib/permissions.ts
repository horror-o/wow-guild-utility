import type { AppRole } from './types'

// These match the row level security rules in the database. The database
// enforces the rules; these functions only decide what the page shows.

export const ROLE_LABELS: Record<AppRole, string> = {
  member: 'Member',
  raid_leader: 'Raid leader',
  officer: 'Officer',
  gm: 'GM',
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

/**
 * Which roles `actor` may give to someone who currently has `targetRole`.
 * The GM can set anything; officers can only move people between member and
 * raid leader.
 */
export function assignableRoles(actor: AppRole | undefined, targetRole: AppRole): AppRole[] {
  if (actor === 'gm') return ['member', 'raid_leader', 'officer', 'gm']
  if (actor === 'officer' && (targetRole === 'member' || targetRole === 'raid_leader')) {
    return ['member', 'raid_leader']
  }
  return []
}

/** Raid leaders, officers and the GM put people in teams and order the reserves. */
export function canManageTeams(role: AppRole | undefined): boolean {
  return canViewRoster(role)
}

/** Only the GM and officers schedule, move and cancel raids. */
export function canManageRaids(role: AppRole | undefined): boolean {
  return isOfficer(role)
}
