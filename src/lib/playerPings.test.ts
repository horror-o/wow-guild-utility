import { describe, expect, it } from 'vitest'
import { pingNews } from './playerPings'

const none = { was_answer: null, was_placement: null, answer: null, placement: null }
const reserve = { answer: 'coming', placement: 'reserve' } as const
const team = { answer: 'coming', placement: 'team' } as const
const was = (s: typeof reserve | typeof team) => ({ was_answer: s.answer, was_placement: s.placement })
const text = (ping: Omit<Parameters<typeof pingNews>[0], 'kind'>) => pingNews({ kind: 'signup', ...ping }).text

describe('pingNews', () => {
  it('names new and cancelled raids', () => {
    expect(pingNews({ kind: 'raid', ...none }).text).toBe('New raid')
    expect(pingNews({ kind: 'cancelled', ...none }).text).toBe('Cancelled')
  })
  it('covers joining and leaving the team', () => {
    expect(text({ ...was(reserve), ...team })).toBe("You're in the team")
    expect(text({ ...was(team), ...reserve })).toBe('Moved to the reserves')
    expect(text({ ...was(team), answer: null, placement: null })).toBe("You're off the raid")
  })
  it('covers being signed up by a leader', () => {
    expect(text({ ...none, ...reserve })).toBe('Signed up, in the reserves')
    expect(text({ ...none, ...team })).toBe("You're in the team")
  })
  it('puts a change of place before a change of answer', () => {
    expect(text({ ...was(reserve), answer: 'maybe', placement: 'team' })).toBe("You're in the team")
    expect(text({ ...was(team), answer: 'absent', placement: 'reserve' })).toBe("Marked as can't make it")
  })
  it('covers a new answer alone', () => {
    expect(text({ ...was(team), answer: 'maybe', placement: 'team' })).toBe('Marked as maybe')
    expect(text({ was_answer: 'maybe', was_placement: 'team', ...team })).toBe('Marked as coming')
  })
})
