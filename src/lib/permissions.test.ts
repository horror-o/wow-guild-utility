import { describe, expect, it } from 'vitest'
import { assignableRoles, canViewNotes, canViewRoster } from './permissions'

describe('canViewRoster', () => {
  it('lets raid leaders, officers and the GM see the roster', () => {
    expect(canViewRoster('raid_leader')).toBe(true)
    expect(canViewRoster('officer')).toBe(true)
    expect(canViewRoster('gm')).toBe(true)
    expect(canViewRoster('member')).toBe(false)
    expect(canViewRoster(undefined)).toBe(false)
  })
})

describe('canViewNotes', () => {
  it('keeps notes to officers and the GM', () => {
    expect(canViewNotes('raid_leader')).toBe(false)
    expect(canViewNotes('officer')).toBe(true)
    expect(canViewNotes('gm')).toBe(true)
  })
})

describe('assignableRoles', () => {
  it('lets the GM set any role', () => {
    expect(assignableRoles('gm', 'officer')).toEqual(['member', 'raid_leader', 'officer', 'gm'])
  })
  it('lets officers appoint raid leaders but not officers', () => {
    expect(assignableRoles('officer', 'member')).toEqual(['member', 'raid_leader'])
    expect(assignableRoles('officer', 'officer')).toEqual([])
  })
  it('gives members nothing', () => {
    expect(assignableRoles('member', 'member')).toEqual([])
  })
})
