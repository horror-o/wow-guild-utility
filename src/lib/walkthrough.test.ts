import { afterEach, describe, expect, it, vi } from 'vitest'
import { gridHours, slotRange } from './availability'
import { availabilityDemo, dragPath, markWalkthroughSeen, seenWalkthrough } from './walkthrough'

describe('dragPath', () => {
  it('runs straight down one day', () => {
    expect(dragPath({ weekday: 4, slot: 38 }, { weekday: 4, slot: 41 })).toEqual([
      { weekday: 4, slot: 38 },
      { weekday: 4, slot: 39 },
      { weekday: 4, slot: 40 },
      { weekday: 4, slot: 41 },
    ])
  })

  it('crosses from Saturday to Sunday halfway down', () => {
    const path = dragPath({ weekday: 6, slot: 36 }, { weekday: 0, slot: 41 })
    expect(path.map((c) => c.weekday)).toEqual([6, 6, 6, 0, 0, 0])
    expect(path.map((c) => c.slot)).toEqual([36, 37, 38, 39, 40, 41])
  })

  it('is one cell for a tap', () => {
    expect(dragPath({ weekday: 2, slot: 45 }, { weekday: 2, slot: 45 })).toEqual([{ weekday: 2, slot: 45 }])
  })
})

describe('availabilityDemo', () => {
  it('paints inside the raid hours wherever the player lives', () => {
    for (const zone of ['Australia/Adelaide', 'Australia/Perth', 'America/Los_Angeles', 'Europe/London']) {
      const hours = gridHours(zone, { y: 2026, m: 12, d: 10 })
      const shown = new Set(slotRange(hours.first, hours.last))
      const demo = availabilityDemo(hours.first)
      const cells = [...demo.free, ...demo.across, ...demo.maybe, demo.rubOut, ...demo.clear]
      for (const c of cells) expect(shown.has(c.slot)).toBe(true)
    }
  })

  it('starts the free run at 7 pm in Adelaide', () => {
    const demo = availabilityDemo(gridHours('Australia/Adelaide', { y: 2026, m: 12, d: 10 }).first)
    expect(demo.free[0]).toEqual({ weekday: 4, slot: 38 })
  })
})

describe('seenWalkthrough', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('remembers each player on their own', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    })
    expect(seenWalkthrough('availability', 'a')).toBe(false)
    markWalkthroughSeen('availability', 'a')
    expect(seenWalkthrough('availability', 'a')).toBe(true)
    expect(seenWalkthrough('availability', 'b')).toBe(false)
  })

  it('counts it as seen when storage refuses, so it never plays every visit', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
    })
    expect(seenWalkthrough('availability', 'a')).toBe(true)
    expect(() => markWalkthroughSeen('availability', 'a')).not.toThrow()
  })
})
