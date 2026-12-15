import { WEEK_ORDER } from './availability'
import type { Character, SignupWithCharacter } from './types'

/** A page walkthrough plays by itself once per player on each device. */
const KEY = 'tf-walkthrough'

export function seenWalkthrough(page: string, playerId: string): boolean {
  try {
    return localStorage.getItem(`${KEY}:${page}:${playerId}`) !== null
  } catch {
    // Storage that refuses would play it on every visit, so count it as seen.
    return true
  }
}

export function markWalkthroughSeen(page: string, playerId: string): void {
  try {
    localStorage.setItem(`${KEY}:${page}:${playerId}`, '1')
  } catch {
    // Counted as seen anyway, see above.
  }
}

/** The element a scene points at. */
export function find(selector: string): Element {
  const el = document.querySelector(selector)
  if (!el) throw new Error(`Nothing at ${selector}`)
  return el
}

/** How a scene tells someone to press a button: "Tap" on a touch screen, "Click" elsewhere. */
export function pressWord(): string {
  return window.matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click'
}

export interface Cell {
  weekday: number
  slot: number
}

/** The cells a hand passes over dragging in a straight line from one cell to another, in raid week order. */
export function dragPath(from: Cell, to: Cell): Cell[] {
  const c0 = WEEK_ORDER.indexOf(from.weekday)
  const c1 = WEEK_ORDER.indexOf(to.weekday)
  const n = Math.max(Math.abs(c1 - c0), Math.abs(to.slot - from.slot))
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = n === 0 ? 0 : i / n
    return {
      weekday: WEEK_ORDER[Math.round(c0 + (c1 - c0) * t)],
      slot: Math.round(from.slot + (to.slot - from.slot) * t),
    }
  })
}

/**
 * Where the Availability walkthrough paints, counted from `first`, the top row
 * of the guild's raid hours (9 am in Adelaide). All of it falls in the evening.
 */
export function availabilityDemo(first: number) {
  const at = (weekday: number, hour: number, half = 0): Cell => ({ weekday, slot: first + (hour - 9) * 2 + half })
  return {
    /** Free, Thursday 7 pm to 10 pm. */
    free: [at(4, 19), at(4, 21, 1)],
    /** Free across Saturday and Sunday, 6 pm to 9 pm. */
    across: [at(6, 18), at(0, 20, 1)],
    /** If needed, Tuesday 8 pm to 11 pm. */
    maybe: [at(2, 20), at(2, 22, 1)],
    /** The last half hour on Tuesday, tapped out again. */
    rubOut: at(2, 22, 1),
    /** Sunday wiped with the Clear brush. */
    clear: [at(0, 18), at(0, 20, 1)],
  } satisfies Record<string, Cell | Cell[]>
}

/** The Raids walkthrough's practice signup. It is only ever shown, never saved. */
export const PRACTICE_ID = 'practice'

/** A practice signup as it stands just after signing up: coming, and last in the reserves. */
export function practiceSignup(raidId: string, playerId: string, character: Character, at: Date): SignupWithCharacter {
  return {
    id: PRACTICE_ID,
    raid_id: raidId,
    character_id: character.id,
    player_id: playerId,
    answer: 'coming',
    placement: 'reserve',
    role: null,
    reserve_order: Number.MAX_SAFE_INTEGER,
    created_at: at.toISOString(),
    character,
  }
}

/**
 * A raid's signups as the walkthrough shows them. The player's own signup
 * steps aside for the practice one, so it starts from not signed up.
 */
export function withPractice(
  signups: SignupWithCharacter[],
  playerId: string,
  practice: SignupWithCharacter | null,
): SignupWithCharacter[] {
  const others = signups.filter((s) => s.player_id !== playerId)
  return practice ? [...others, practice] : others
}
