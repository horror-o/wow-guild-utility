import { afterEach, describe, expect, it, vi } from 'vitest'
import { gridHours, slotRange } from './availability'
import { reserveList, reserveRoll } from './raids'
import type { Character, SignupWithCharacter } from './types'
import {
  PRACTICE_ID,
  availabilityDemo,
  dragPath,
  markWalkthroughSeen,
  practiceSignup,
  seenWalkthrough,
  withPractice,
} from './walkthrough'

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

describe('practice signups', () => {
  const character = (id: string, owner: string): Character => ({
    id,
    owner_id: owner,
    name: id,
    class: 'Mage',
    spec: null,
    role: 'damage',
    roles: ['damage'],
    level: 60,
    is_main: true,
    ready_for_raids: true,
    created_at: '2026-12-01T00:00:00Z',
  })
  const signup = (id: string, owner: string, order: number): SignupWithCharacter => ({
    id,
    raid_id: 'r1',
    character_id: id,
    player_id: owner,
    answer: 'coming',
    placement: 'reserve',
    role: null,
    reserve_order: order,
    created_at: '2026-12-10T00:00:00Z',
    character: character(id, owner),
  })
  const signups = [signup('a', 'p1', 1), signup('mine', 'me', 2), signup('b', 'p2', 3)]
  const practice = practiceSignup('r1', 'me', character('Pyra', 'me'), new Date('2026-12-15T01:00:00Z'))

  it('starts coming, in the reserves', () => {
    expect(practice).toMatchObject({ id: PRACTICE_ID, raid_id: 'r1', player_id: 'me', answer: 'coming', placement: 'reserve' })
  })

  it("hides the player's own signup before they practise signing up", () => {
    expect(withPractice(signups, 'me', null).map((s) => s.id)).toEqual(['a', 'b'])
  })

  it('puts the practice signup last in the reserves', () => {
    const shown = withPractice(signups, 'me', practice)
    expect(reserveRoll(shown).map((s) => s.id)).toEqual(['a', 'b', PRACTICE_ID])
  })

  it("keeps its place when it can't make it", () => {
    const shown = withPractice(signups, 'me', { ...practice, answer: 'absent' })
    expect(reserveRoll(shown).map((s) => s.id)).toEqual(['a', 'b', PRACTICE_ID])
    expect(reserveList(shown).map((s) => s.id)).toEqual(['a', 'b'])
  })
})
