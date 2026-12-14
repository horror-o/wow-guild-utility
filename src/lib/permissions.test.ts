import { describe, expect, it } from 'vitest'
import { assignableRoles, canFillAvailability, canViewNotes, canViewRoster } from './permissions'

describe('canViewRoster', () => {
  it('lets raid leaders, officers and the GM see the roster', () => {
    expect(canViewRoster('raid_leader')).toBe(true)
    expect(canViewRoster('officer')).toBe(true)
    expect(canViewRoster('gm')).toBe(true)
    expect(canViewRoster('member')).toBe(false)
    expect(canViewRoster('raider')).toBe(false)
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
  it('lets the GM and officers set any role', () => {
    expect(assignableRoles('gm')).toEqual(['member', 'raider', 'raid_leader', 'officer', 'gm'])
    expect(assignableRoles('officer')).toEqual(['member', 'raider', 'raid_leader', 'officer', 'gm'])
  })
  it('gives raid leaders and members nothing', () => {
    expect(assignableRoles('raid_leader')).toEqual([])
    expect(assignableRoles('member')).toEqual([])
  })
})

describe('canFillAvailability', () => {
  it('keeps availability to raiders and up', () => {
    expect(canFillAvailability('raider')).toBe(true)
    expect(canFillAvailability('raid_leader')).toBe(true)
    expect(canFillAvailability('gm')).toBe(true)
    expect(canFillAvailability('member')).toBe(false)
    expect(canFillAvailability(undefined)).toBe(false)
  })
})
