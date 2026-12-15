import { describe, expect, it } from 'vitest'
import { activityById, hiddenIds } from './activity'

const rows = [
  { character_id: 'a', last_active: '2026-10-01T00:00:00Z', hidden_from: '2026-11-12T00:00:00Z', delete_from: '2027-05-12T00:00:00Z' },
  { character_id: 'b', last_active: '2026-12-01T00:00:00Z', hidden_from: '2027-03-23T00:00:00Z', delete_from: '2027-09-23T00:00:00Z' },
]

describe('hiddenIds', () => {
  it('hides characters past their date', () => {
    expect([...hiddenIds(activityById(rows), new Date('2026-12-15T00:00:00Z'))]).toEqual(['a'])
  })
  it('hides them from the moment the date comes', () => {
    expect(hiddenIds(activityById(rows), new Date('2026-11-12T00:00:00Z')).has('a')).toBe(true)
  })
  it('keeps the dates', () => {
    expect(activityById(rows).get('b')?.deleteFrom.toISOString()).toBe('2027-09-23T00:00:00.000Z')
  })
})
