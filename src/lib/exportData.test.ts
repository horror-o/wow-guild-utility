import { describe, expect, it } from 'vitest'
import type { AvailabilityRow } from './availability'
import { adelaideTime, buildExport, exportFileName, exportFrom, slotTime, weekRanges, type ExportInput } from './exportData'
import type { Character, Player, Raid, Signup } from './types'

/** Friday 11 December 2026, 9 pm in Adelaide (summer time, UTC+10:30). */
const NOW = new Date('2026-12-11T10:30:00Z')

function player(id: string, name: string, role: Player['role'] = 'member'): Player {
  return { id, display_name: name, role, has_login: true, created_at: '' }
}

function character(id: string, owner: string, name: string, cls: string, role: Character['role'], main = true, roles = [role]): Character {
  return { id, owner_id: owner, name, class: cls, spec: null, role, roles, level: 60, is_main: main, ready_for_raids: true, created_at: '' }
}

function evening(player_id: string, weekday: number, from: number, to: number, time_zone = 'Australia/Adelaide'): AvailabilityRow[] {
  return Array.from({ length: to - from }, (_, i) => ({
    player_id,
    cycle_week: 0 as const,
    weekday,
    slot: from + i,
    level: 'free' as const,
    time_zone,
    updated_at: '',
  }))
}

function input(extra: Partial<ExportInput> = {}): ExportInput {
  return {
    now: NOW,
    exportedBy: 'horror',
    players: [player('p1', 'Sam', 'officer'), player('p2', 'Alex', 'raider')],
    characters: [
      character('c1', 'p1', 'Grom Hammer', 'Warrior', 'tank'),
      character('c2', 'p1', 'Zug Zug', 'Priest', 'healer', false),
      character('c3', 'p2', 'Vol Jin', 'Druid', 'damage', true, ['healer', 'damage']),
    ],
    notes: [{ player_id: 'p2', note: 'raids with Sam', updated_by: 'p1', updated_at: '' }],
    availability: [],
    raids: [],
    signups: [],
    raidNotes: [],
    signupNotes: [],
    instances: [
      { name: 'Hyjal Summit', size: 20, sort_order: 2 },
      { name: 'Barrow Deeps', size: 10, sort_order: 1 },
    ],
    ...extra,
  }
}

describe('slotTime', () => {
  it('uses a 24 hour clock and wraps past midnight', () => {
    expect(slotTime(39)).toBe('19:30')
    expect(slotTime(50)).toBe('01:00')
    expect(slotTime(0)).toBe('00:00')
  })
})

describe('weekRanges', () => {
  it('joins half hours into ranges and keeps late hours on their evening', () => {
    const rows = [
      ...evening('p', 4, 40, 50),
      { player_id: 'p', cycle_week: 0 as const, weekday: 4, slot: 50, level: 'maybe' as const, time_zone: 'Australia/Adelaide', updated_at: '' },
    ]
    const days = weekRanges(rows, 4)
    expect(days.map((d) => d.day)).toEqual([
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
      'Monday',
      'Tuesday',
    ])
    expect(days[1]).toEqual({ day: 'Thursday', free: ['20:00-01:00'], if_needed: ['01:00-01:30'] })
    expect(days[2]).toEqual({ day: 'Friday', free: [], if_needed: [] })
  })

  it('reads slots saved after midnight on the next day as the evening before', () => {
    // Friday 0:30 to 1:30, as the grid would save a Thursday late night in the morning's day.
    const rows = evening('p', 5, 1, 3)
    expect(weekRanges(rows, 4)[1].free).toEqual(['00:30-01:30'])
  })
})

describe('adelaideTime', () => {
  it('names the day, date and 24 hour time in Adelaide', () => {
    expect(adelaideTime(new Date('2026-12-10T09:30:00Z'))).toBe('Thursday 10 December 2026, 20:00')
  })
})

describe('exportFrom and exportFileName', () => {
  it('starts four raid weeks before this one', () => {
    expect(exportFrom(NOW)).toEqual({ y: 2026, m: 11, d: 11 })
  })
  it('names the file by the Adelaide date', () => {
    expect(exportFileName(new Date('2026-12-04T14:00:00Z'))).toBe('tree-fiddy-data-2026-12-05.json')
  })
})

describe('buildExport', () => {
  it('lists players with characters, roles they could play and private notes', () => {
    const data = buildExport(input())
    expect(data.format).toBe('tree-fiddy-export')
    expect(data.exported_by).toBe('horror')
    expect(data.players.map((p) => p.name)).toEqual(['Alex', 'Sam'])
    const sam = data.players[1]
    expect(sam.site_role).toBe('officer')
    expect(sam.officer_note).toBeNull()
    expect(sam.characters.map((c) => c.name)).toEqual(['Grom Hammer', 'Zug Zug'])
    expect(sam.characters[0].can_play).toEqual(['tank'])
    expect(sam.characters[0].class_can_play).toEqual(['tank', 'damage'])
    expect(data.players[0].officer_note).toBe('raids with Sam')
    expect(data.players[0].characters[0].can_play).toEqual(['damage', 'healer'])
    expect(data.players[0].characters[0].class_can_play).toEqual(['tank', 'healer', 'damage'])
    expect(data.raid_instances.map((i) => i.name)).toEqual(['Barrow Deeps', 'Hyjal Summit'])
    expect(data.usual_mix['10']).toEqual({ tank: 2, healer: 3, damage: 5 })
  })

  it('shows availability in Adelaide time, whatever zone it was entered in', () => {
    // Thursday 6 pm to 9 pm in Perth is 8:30 pm to 11:30 pm in Adelaide in December.
    const data = buildExport(input({ availability: evening('p2', 4, 36, 42, 'Australia/Perth') }))
    const alex = data.players[0]
    expect(alex.availability.filled_in).toBe(true)
    expect(alex.availability.entered_in).toBe('Australia/Perth')
    expect(alex.availability.week?.[1].free).toEqual(['20:30-23:30'])
    expect(data.no_availability_yet).toEqual(['Sam'])
  })

  it('ranks the best starts by who is free', () => {
    const availability = [...evening('p1', 4, 38, 46), ...evening('p2', 4, 40, 46)]
    const data = buildExport(input({ availability }))
    const best = data.best_starts['10'][0]
    expect(best).toMatchObject({ day: 'Thursday', from: '20:00', to: '23:00', full_team: false })
    expect(best.free).toEqual(['Alex', 'Sam'])
  })

  it('keeps members\' weeks as extra information that best starts leave out', () => {
    const players = [player('p1', 'Sam', 'officer'), player('p2', 'Alex', 'raider'), player('p3', 'Kit')]
    const availability = [...evening('p1', 4, 40, 46), ...evening('p3', 5, 40, 46)]
    const data = buildExport(input({ players, availability }))
    const [alex, kit, sam] = data.players
    expect(kit.availability.supplemental).toBe(true)
    expect(kit.availability.week?.[2].free).toEqual(['20:00-23:00'])
    expect(sam.availability.supplemental).toBe(false)
    expect(data.best_starts['10'].every((s) => s.day === 'Thursday' && !s.free.includes('Kit'))).toBe(true)
    expect(data.no_availability_yet).toEqual([alex.name])
  })

  it('gives players whose weeks alternate a Week A and a Week B', () => {
    const weekA = evening('p2', 4, 40, 46).map((r) => ({ ...r, cycle_week: 1 as const }))
    const weekB = evening('p2', 5, 40, 46).map((r) => ({ ...r, cycle_week: 2 as const }))
    const data = buildExport(input({ availability: [...weekA, ...weekB, ...evening('p1', 4, 40, 46)] }))
    const [alex, sam] = data.players
    expect(alex.availability.alternates).toBe(true)
    expect(alex.availability.week).toBeUndefined()
    expect(alex.availability.week_a?.[1].free).toEqual(['20:00-23:00'])
    expect(alex.availability.week_b?.[2].free).toEqual(['20:00-23:00'])
    expect(sam.availability.alternates).toBe(false)
    expect(sam.availability.week?.[1].free).toEqual(['20:00-23:00'])
    expect(data.cycle).toEqual({
      this_week: { starts: '2026-12-09', is: 'A' },
      next_week: { starts: '2026-12-16', is: 'B' },
    })
    // Alex is only free on Thursdays in Week A, so every week it's Sam alone.
    expect(data.best_starts['10'][0].free).toEqual(['Sam'])
  })

  it('lists raids with leader, mix, team and reserves in order', () => {
    const raid: Raid = {
      id: 'r1',
      instance: 'Barrow Deeps',
      title: 'Barrow Deeps',
      notes: 'Bring potions',
      starts_at: '2026-12-10T09:30:00Z',
      size: 10,
      tanks: 1,
      healers: 3,
      main_tank_id: null,
      leader_character_id: 'c1',
      leader_id: 'p1',
      created_by: 'p1',
      created_at: '',
    }
    const signup = (id: string, character_id: string, player_id: string, extra: Partial<Signup> = {}): Signup => ({
      id,
      raid_id: 'r1',
      character_id,
      player_id,
      answer: 'coming',
      placement: 'reserve',
      role: null,
      reserve_order: 0,
      created_at: `2026-12-05T00:00:0${id.slice(1)}Z`,
      ...extra,
    })
    const signups = [
      signup('s1', 'c3', 'p2', { reserve_order: 2 }),
      signup('s2', 'c1', 'p1', { placement: 'team' }),
      signup('s3', 'c2', 'p1', { reserve_order: 1, role: 'damage' }),
    ]
    const data = buildExport(input({ raids: [raid], signups, raidNotes: [{ raid_id: 'r1', note: 'Tentative' }], signupNotes: [{ signup_id: 's1', note: 'Late' }] }))
    const out = data.raids[0]
    expect(out.notes).toBe('Bring potions')
    expect(out.leader_note).toBe('Tentative')
    expect(out.signups.map((s) => s.leader_note)).toEqual([null, null, 'Late'])
    expect(out.starts).toBe('Thursday 10 December 2026, 20:00')
    expect(out.week_of).toBe('2026-12-09')
    expect(out.finished).toBe(true)
    expect(out.mix).toEqual({ tank: 1, healer: 3, damage: 6 })
    expect(out.mix_changed).toBe(true)
    expect(out.leader).toEqual({ character: 'Grom Hammer', player: 'Sam' })
    expect(out.team_count).toBe(1)
    expect(out.still_needed).toEqual(['Needs 3 healers and 6 damage dealers'])
    expect(out.signups.map((s) => [s.character, s.placement, s.reserve_position, s.plays])).toEqual([
      ['Grom Hammer', 'team', null, 'tank'],
      ['Zug Zug', 'reserve', 1, 'damage'],
      ['Vol Jin', 'reserve', 2, 'damage'],
    ])
  })

  it('never puts a note in the file when the database gave none', () => {
    const data = buildExport(input({ notes: [] }))
    expect(JSON.stringify(data)).not.toContain('raids with Sam')
  })
})
