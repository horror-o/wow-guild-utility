import {
  alternates,
  bestStarts,
  bothWeeks,
  buildPeople,
  cycleWeekOf,
  gridHours,
  guildWeek,
  rowsForWeek,
  rowsIn,
  slotKey,
  weekFromRows,
  WEEK_ORDER,
  DAY_LONG,
  type AvailabilityRow,
  type Level,
} from './availability'
import { composition, playedRole, raidComposition, reserveList, teamSummary } from './raids'
import { classRoles, rolesOf, sortCharacters } from './characters'
import { isRaider } from './permissions'
import { GUILD_TIME_ZONE, RAID_LENGTH_MS, addDays, dayKey, localParts, localToday, monthName, weekStart, weekdayName, type Day } from './time'
import type { AppRole, Character, Player, PlayerNote, Raid, RaidInstance, RaidNote, RaidRole, Signup, SignupAnswer, SignupNote } from './types'

// The officer data download: one JSON file with everything needed to plan
// teams. It is written to be read by people and by Claude, so it uses names
// next to ids and Adelaide times next to UTC.

const EXPORT_FORMAT = 'tree-fiddy-export'
const EXPORT_VERSION = 3

/** How many raid weeks back the download reaches, besides the current one. */
const PAST_WEEKS = 4

/** Raid length the best starts are worked out for, in half hours. */
const BEST_START_LENGTH = 6

const ABOUT = [
  'Times are Adelaide time (Australia/Adelaide) on a 24 hour clock. Fields ending in _utc are UTC.',
  'Raid weeks run Wednesday to Tuesday. The weekly reset is Tuesday 15:00 UTC, which is early Wednesday morning in Adelaide (1:30 am in summer, 12:30 am in winter).',
  'availability is each player\'s usual week, not one date. A range past midnight, like 22:00-01:00, belongs to the evening it starts on.',
  'Some players\' weeks alternate. They have week_a and week_b instead of week. Week A is the raid week starting Wednesday 9 December 2026 and every second week after it. cycle says which one this week and next week are.',
  'free means they can raid then. if_needed means they can if the team is short.',
  'A character\'s role is its main role. can_play lists every role the player is happy to play on it, main role first. class_can_play lists every role its class can fill. plays on a signup is the role for that raid.',
  'Each player is one person on Discord with up to 4 characters. One person can only be in one raid at a time, whichever character they bring.',
  'Any character can lead a raid. Leaders are usually the GM or an officer.',
  'usual_mix is the default number of tanks, healers and damage for each raid size. A raid leader can change it for one raid.',
  'best_starts lists the best 3 hour windows in the usual week for a 10 and a 20 player raid. Players whose weeks alternate only count where they are free in both weeks. full_team means the free players can fill every role.',
  'Members (site_role member) are guildies still levelling and pugs. Their availability has supplemental: true. Use it as extra information only: best_starts and no_availability_yet count raiders and up, and raid times should be picked from raiders\' weeks.',
  'notes on a raid are public. leader_note is private to raid leaders, officers and the GM: on a raid, such as "Tentative", and on a signup, about that player in that raid.',
  'officer_note is private to the GM and officers. Keep this file among the officers.',
]

export interface ExportInput {
  now: Date
  exportedBy: string
  players: Player[]
  characters: Character[]
  notes: PlayerNote[]
  availability: AvailabilityRow[]
  raids: Raid[]
  signups: Signup[]
  raidNotes: RaidNote[]
  signupNotes: SignupNote[]
  instances: RaidInstance[]
}

export interface ExportCharacter {
  id: string
  name: string
  class: string
  spec: string | null
  role: RaidRole
  can_play: RaidRole[]
  class_can_play: RaidRole[]
  main: boolean
  ready_for_raids: boolean
  level: number
}

export interface ExportDay {
  day: string
  free: string[]
  if_needed: string[]
}

export interface ExportPlayer {
  id: string
  name: string
  site_role: AppRole
  officer_note: string | null
  characters: ExportCharacter[]
  availability: {
    filled_in: boolean
    supplemental: boolean
    entered_in: string | null
    alternates: boolean
    week?: ExportDay[]
    week_a?: ExportDay[]
    week_b?: ExportDay[]
  }
}

export interface ExportCycleWeek {
  starts: string
  is: 'A' | 'B'
}

export interface ExportSignup {
  character: string
  character_id: string
  class: string
  player: string
  player_id: string
  answer: SignupAnswer
  placement: 'team' | 'reserve'
  plays: RaidRole
  reserve_position: number | null
  leader_note: string | null
  signed_up_utc: string
}

export interface ExportRaid {
  id: string
  instance: string
  title: string
  notes: string
  leader_note: string | null
  week_of: string
  starts: string
  starts_utc: string
  finished: boolean
  size: number
  mix: Record<RaidRole, number>
  mix_changed: boolean
  leader: { character: string; player: string } | null
  team_count: number
  still_needed: string[]
  signups: ExportSignup[]
}

export interface ExportStart {
  day: string
  from: string
  to: string
  full_team: boolean
  full_team_if_needed: boolean
  free: string[]
  if_needed: string[]
}

export interface GuildExport {
  format: typeof EXPORT_FORMAT
  version: number
  guild: string
  exported_utc: string
  exported_at: string
  exported_by: string
  about: string[]
  usual_mix: Record<string, Record<RaidRole, number>>
  raid_instances: { name: string; size: number }[]
  cycle: { this_week: ExportCycleWeek; next_week: ExportCycleWeek }
  players: ExportPlayer[]
  no_availability_yet: string[]
  best_starts: Record<string, ExportStart[]>
  raids: ExportRaid[]
}

/** "19:30" */
function clock(h: number, mi: number): string {
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
}

/** "19:30" for a slot, wrapping past midnight. */
export function slotTime(slot: number): string {
  const minutes = (((slot * 30) % 1440) + 1440) % 1440
  return clock(Math.floor(minutes / 60), minutes % 60)
}

/**
 * One player's usual week as ranges per day, in Adelaide time. Days run from
 * `dayStart` to the same time next day, so a late raid stays on its evening.
 */
export function weekRanges(rows: Pick<AvailabilityRow, 'weekday' | 'slot' | 'level'>[], dayStart: number): ExportDay[] {
  const week = weekFromRows(rows)
  return WEEK_ORDER.map((weekday) => {
    const out: Record<Level, string[]> = { free: [], maybe: [] }
    let run: { level: Level; from: number } | null = null
    for (let slot = dayStart; slot <= dayStart + 48; slot++) {
      const level = slot < dayStart + 48 ? week.get(slotKey(weekday, slot)) ?? null : null
      if (run && run.level !== level) {
        out[run.level].push(`${slotTime(run.from)}-${slotTime(slot)}`)
        run = null
      }
      if (level && !run) run = { level, from: slot }
    }
    return { day: DAY_LONG[weekday], free: out.free, if_needed: out.maybe }
  })
}

/** "Thursday 10 December 2026, 20:00" in Adelaide. */
export function adelaideTime(date: Date): string {
  const p = localParts(date, GUILD_TIME_ZONE)
  return `${weekdayName(p)} ${p.d} ${monthName(p.m)} ${p.y}, ${clock(p.h, p.mi)}`
}

/** Where the download starts: the raid week `PAST_WEEKS` before this one, in Adelaide. */
export function exportFrom(now: Date): Day {
  return addDays(weekStart(localToday(now, GUILD_TIME_ZONE)), -7 * PAST_WEEKS)
}

export function exportFileName(now: Date): string {
  return `tree-fiddy-data-${dayKey(localToday(now, GUILD_TIME_ZONE))}.json`
}

export function buildExport(input: ExportInput): GuildExport {
  const { now, players, characters, notes, availability, raids, signups, raidNotes, signupNotes, instances } = input
  const week = weekStart(localToday(now, GUILD_TIME_ZONE))
  const nextWeek = addDays(week, 7)
  const { dayStart } = gridHours(GUILD_TIME_ZONE, week)
  const thisRows = rowsForWeek(availability, GUILD_TIME_ZONE, week)
  const nextRows = rowsForWeek(availability, GUILD_TIME_ZONE, nextWeek)
  const cycleWeek = (start: Day): ExportCycleWeek => ({ starts: dayKey(start), is: cycleWeekOf(start) === 1 ? 'A' : 'B' })
  /** One player's Week A or Week B in Adelaide time, dated from whichever of this week and next it is. */
  const cycleRanges = (id: string, cycle: 1 | 2) => {
    const start = cycleWeekOf(week) === cycle ? week : nextWeek
    const own = availability.filter((r) => r.player_id === id && r.cycle_week === cycle)
    return weekRanges(rowsIn(own, GUILD_TIME_ZONE, start), dayStart)
  }

  const playerName = new Map(players.map((p) => [p.id, p.display_name]))
  const characterById = new Map(characters.map((c) => [c.id, c]))
  const noteFor = new Map(notes.map((n) => [n.player_id, n.note]))
  const raidNoteFor = new Map(raidNotes.map((n) => [n.raid_id, n.note]))
  const signupNoteFor = new Map(signupNotes.map((n) => [n.signup_id, n.note]))
  const byName = [...players].sort((a, b) => a.display_name.localeCompare(b.display_name))

  const exportPlayers: ExportPlayer[] = byName.map((p) => {
    const own = availability.filter((r) => r.player_id === p.id)
    const note = noteFor.get(p.id)?.trim()
    return {
      id: p.id,
      name: p.display_name,
      site_role: p.role,
      officer_note: note ? note : null,
      characters: sortCharacters(characters.filter((c) => c.owner_id === p.id)).map((c) => ({
        id: c.id,
        name: c.name,
        class: c.class,
        spec: c.spec,
        role: c.role,
        can_play: rolesOf(c),
        class_can_play: classRoles(c.class),
        main: c.is_main,
        ready_for_raids: c.ready_for_raids,
        level: c.level,
      })),
      availability: {
        filled_in: own.length > 0,
        supplemental: !isRaider(p.role),
        entered_in: own[0]?.time_zone || (own.length > 0 ? GUILD_TIME_ZONE : null),
        alternates: alternates(own),
        ...(alternates(own)
          ? { week_a: cycleRanges(p.id, 1), week_b: cycleRanges(p.id, 2) }
          : {
              week: weekRanges(
                thisRows.filter((r) => r.player_id === p.id),
                dayStart,
              ),
            }),
      },
    }
  })

  // Best starts go by raiders and up only, the same as the Best times page.
  const raiders = byName.filter((p) => isRaider(p.role))
  const counts = new Set(raiders.map((p) => p.id))
  const counted = (rows: AvailabilityRow[]) => guildWeek(rows.filter((r) => counts.has(r.player_id)))
  const people = buildPeople(raiders, characters)
  const index = alternates(availability.filter((r) => counts.has(r.player_id)))
    ? bothWeeks(counted(thisRows), counted(nextRows))
    : counted(thisRows)
  const range = gridHours(GUILD_TIME_ZONE, week)
  const startsFor = (size: number): ExportStart[] =>
    bestStarts(index, people, size, BEST_START_LENGTH, range).map((s) => ({
      day: DAY_LONG[s.weekday],
      from: slotTime(s.slot),
      to: slotTime(s.slot + s.length),
      full_team: s.team,
      full_team_if_needed: s.teamIfNeeded,
      free: s.free.map((x) => x.name),
      if_needed: s.maybe.map((x) => x.name),
    }))

  const exportRaids: ExportRaid[] = [...raids]
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map((raid) => {
      const own = signups
        .filter((s) => s.raid_id === raid.id)
        .flatMap((s) => {
          const character = characterById.get(s.character_id)
          return character ? [{ ...s, character }] : []
        })
      const team = own.filter((s) => s.placement === 'team')
      const reserves = reserveList(own)
      const leader = raid.leader_character_id ? characterById.get(raid.leader_character_id) : undefined
      const want = raidComposition(raid)
      const summary = teamSummary(raid.size, team, Boolean(raid.leader_character_id), want)
      const starts = new Date(raid.starts_at)
      const ordered = [
        ...team.sort((a, b) => a.character.name.localeCompare(b.character.name)),
        ...reserves,
        ...own.filter((s) => s.placement === 'reserve' && !reserves.includes(s)),
      ]
      return {
        id: raid.id,
        instance: raid.instance,
        title: raid.title,
        notes: raid.notes,
        leader_note: raidNoteFor.get(raid.id) || null,
        week_of: dayKey(weekStart(localToday(starts, GUILD_TIME_ZONE))),
        starts: adelaideTime(starts),
        starts_utc: raid.starts_at,
        finished: starts.getTime() + RAID_LENGTH_MS <= now.getTime(),
        size: raid.size,
        mix: want,
        mix_changed: raid.tanks != null && raid.healers != null,
        leader: leader
          ? { character: leader.name, player: playerName.get(leader.owner_id) ?? '' }
          : null,
        team_count: team.length,
        still_needed: summary.issues,
        signups: ordered.map((s) => ({
          character: s.character.name,
          character_id: s.character_id,
          class: s.character.class,
          player: playerName.get(s.player_id) ?? '',
          player_id: s.player_id,
          answer: s.answer,
          placement: s.placement,
          plays: playedRole(s),
          reserve_position: reserves.includes(s) ? reserves.indexOf(s) + 1 : null,
          leader_note: signupNoteFor.get(s.id) || null,
          signed_up_utc: s.created_at,
        })),
      }
    })

  const sizes = [...new Set([10, 20, 40, ...instances.map((i) => i.size)])].sort((a, b) => a - b)

  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    guild: 'Tree Fiddy',
    exported_utc: now.toISOString(),
    exported_at: adelaideTime(now),
    exported_by: input.exportedBy,
    about: ABOUT,
    cycle: { this_week: cycleWeek(week), next_week: cycleWeek(nextWeek) },
    usual_mix: Object.fromEntries(sizes.map((size) => [String(size), composition(size)])),
    raid_instances: [...instances]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => ({ name: i.name, size: i.size })),
    players: exportPlayers,
    no_availability_yet: exportPlayers
      .filter((p) => !p.availability.filled_in && !p.availability.supplemental)
      .map((p) => p.name),
    best_starts: { '10': startsFor(10), '20': startsFor(20) },
    raids: exportRaids,
  }
}
