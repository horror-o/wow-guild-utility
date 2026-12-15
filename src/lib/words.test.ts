import { describe, expect, it } from 'vitest'
import { count, listed, withArticle } from './words'

describe('count', () => {
  it('uses the singular for one and the plural for anything else', () => {
    expect(count(1, 'player')).toBe('1 player')
    expect(count(0, 'player')).toBe('0 players')
    expect(count(12, 'character')).toBe('12 characters')
  })
  it('takes an odd plural', () => {
    expect(count(2, 'person', 'people')).toBe('2 people')
  })
})

describe('withArticle', () => {
  it('picks a or an from the first letter', () => {
    expect(withArticle('healer')).toBe('a healer')
    expect(withArticle('Arcane damage dealer')).toBe('an Arcane damage dealer')
    expect(withArticle('officer')).toBe('an officer')
    expect(withArticle('raid leader')).toBe('a raid leader')
  })
})

describe('listed', () => {
  it('joins with commas and a final and', () => {
    expect(listed([])).toBe('')
    expect(listed(['2 hours'])).toBe('2 hours')
    expect(listed(['2 hours', '5 minutes'])).toBe('2 hours and 5 minutes')
    expect(listed(['1 day', '2 hours', '5 minutes'])).toBe('1 day, 2 hours and 5 minutes')
  })
})
