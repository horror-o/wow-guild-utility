import { fromKey, gridHours, slotKey, slotRange, type Week } from '../lib/availability'
import { TIME_ZONE, localToday, weekStart } from '../lib/time'
import type { CellLook } from './WeekGrid'

/** The guild's raid hours in this device's time, stretched to show anything already marked outside them. */
export function weekSlots(week: Week, now: Date): number[] {
  const raidHours = gridHours(TIME_ZONE, weekStart(localToday(now)))
  let first = raidHours.first
  let last = raidHours.last
  for (const k of week.keys()) {
    const { slot } = fromKey(k, raidHours.dayStart)
    first = Math.min(first, slot - (slot % 2))
    last = Math.max(last, slot | 1)
  }
  return slotRange(first, last)
}

/** Free and if needed marks, with an edge where a run of the same mark starts or stops. */
export function markLook(week: Week, slots: number[]): (weekday: number, slot: number) => CellLook {
  const top = slots[0]
  const bottom = slots[slots.length - 1]
  return (weekday, slot) => {
    const level = week.get(slotKey(weekday, slot))
    if (!level) return { pressed: false }
    const above = slot > top ? week.get(slotKey(weekday, slot - 1)) : undefined
    const below = slot < bottom ? week.get(slotKey(weekday, slot + 1)) : undefined
    const edges = [level, above === level ? '' : 'top', below === level ? '' : 'bottom']
    return {
      className: edges.filter(Boolean).join(' '),
      pressed: true,
      state: level === 'free' ? 'free' : 'free if needed',
    }
  }
}
