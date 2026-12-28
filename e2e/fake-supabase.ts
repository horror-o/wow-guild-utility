// Stands in for src/lib/supabase.ts in the smoke test: a made-up guild kept in
// memory, so every page can be opened without a database. The test signs in
// by putting a player id in localStorage under 'e2e-player'.

type Row = Record<string, unknown>
type Result = { data: unknown; error: null; count?: number }

const MADE = '2026-12-01T00:00:00.000Z'

const ranks: [string, string][] = [
  ['ashka', 'gm'],
  ['brenn', 'officer'],
  ['corvin', 'raid_leader'],
  ['dela', 'raider'],
  ['eskil', 'raider'],
  ['fenna', 'raider'],
  ['gorm', 'raider'],
  ['hessa', 'raider'],
  ['ivo', 'raider'],
  ['jory', 'raider'],
  ['kesh', 'raider'],
  ['lio', 'member'],
  ['mardi', 'member'],
  // Added by the officers and hasn't signed in yet.
  ['nox', 'raider'],
]

const players = ranks.map(([id, role]) => ({
  id,
  display_name: id[0].toUpperCase() + id.slice(1),
  role,
  has_login: id !== 'nox',
  created_at: MADE,
}))

// Owner, name, class, spec and roles, main role first. A player's first character is their main.
const roster: [string, string, string, string | null, string][] = [
  ['ashka', 'Ashka Stonehide', 'Warrior', 'Protection', 'tank damage'],
  ['ashka', 'Ashka Emberroot', 'Druid', 'Restoration', 'healer'],
  ['brenn', 'Brenn Duskwhisper', 'Priest', 'Holy', 'healer'],
  ['corvin', 'Corvin Blackmere', 'Warlock', 'Destruction', 'damage'],
  ['dela', 'Dela Swiftmane', 'Hunter', 'Marksmanship', 'damage'],
  ['dela', 'Dela Mossfoot', 'Shaman', 'Restoration', 'healer damage'],
  ['eskil', 'Eskil Frostbrand', 'Mage', 'Frost', 'damage'],
  ['fenna', 'Fenna Thornbark', 'Druid', 'Feral', 'tank healer damage'],
  ['gorm', 'Gorm Ironvein', 'Warrior', 'Fury', 'damage tank'],
  ['hessa', 'Hessa Rainsong', 'Shaman', 'Restoration', 'healer damage'],
  ['ivo', 'Ivo Quickstep', 'Rogue', 'Combat', 'damage'],
  ['jory', 'Jory Dawnlight', 'Paladin', 'Holy', 'healer'],
  ['kesh', 'Kesh Ashgrove', 'Mage', 'Fire', 'damage'],
  ['kesh', 'Kesh Oldbones', 'Warlock', 'Affliction', 'damage'],
  ['lio', 'Lio Brightwater', 'Shaman', 'Enhancement', 'damage'],
  ['mardi', 'Mardi Gloomfang', 'Warlock', null, 'damage'],
  ['nox', 'Nox Hollowmere', 'Rogue', null, 'damage'],
]

const characters = roster.map(([owner_id, name, wowClass, spec, roles], i) => ({
  id: name.toLowerCase().replace(' ', '-'),
  owner_id,
  name,
  class: wowClass,
  spec,
  role: roles.split(' ')[0],
  roles: roles.split(' '),
  // Dela's shaman is still levelling.
  level: name === 'Dela Mossfoot' ? 52 : 60,
  is_main: roster.findIndex((c) => c[0] === owner_id) === i,
  ready_for_raids: name !== 'Dela Mossfoot',
  created_at: minutesAfter(MADE, i),
}))

const ownerOf = (characterId: string) => characters.find((c) => c.id === characterId)?.owner_id ?? null

// The week of Wednesday 16 December 2026. Times are UTC, Adelaide is 10:30 ahead.
const week: [string, string, string, string, number, number | null, number | null, string | null][] = [
  ['team-a', 'Barrow Deeps', 'Team A', '2026-12-17T09:00:00.000Z', 10, null, null, 'corvin-blackmere'],
  ['hyjal', 'Hyjal Summit', 'Hyjal', '2026-12-20T09:00:00.000Z', 20, 3, 5, 'brenn-duskwhisper'],
  ['onyxia', "Onyxia's Lair", 'Onyxia', '2026-12-22T09:30:00.000Z', 40, null, null, null],
]

const raids = week.map(([id, instance, title, starts_at, size, tanks, healers, leader]) => ({
  id,
  instance,
  title,
  notes: id === 'team-a' ? 'Summons from 7:15 at the Barrow Deeps entrance. Bring your own potions.' : '',
  starts_at,
  size,
  tanks,
  healers,
  leader_character_id: leader,
  leader_id: leader && ownerOf(leader),
  // Ashka is Team A's main tank and Gorm is Hyjal's.
  main_tank_id: { 'team-a': 'team-a-1', hyjal: 'hyjal-2' }[id] ?? null,
  created_by: 'ashka',
  created_at: MADE,
}))

// Character, answer, team or reserves, and the role played when it isn't the character's own.
const signups: Record<string, string[]> = {
  'team-a': [
    'ashka-stonehide coming team',
    'fenna-thornbark coming team',
    'brenn-duskwhisper coming team',
    'hessa-rainsong coming team',
    'corvin-blackmere coming team',
    'dela-swiftmane coming team',
    'eskil-frostbrand coming team',
    'gorm-ironvein maybe team',
    'ivo-quickstep coming reserve',
    'kesh-ashgrove coming reserve',
    'lio-brightwater coming reserve',
    'jory-dawnlight absent reserve',
  ],
  hyjal: [
    'ashka-stonehide coming team',
    'gorm-ironvein coming team tank',
    'fenna-thornbark coming team healer',
    'brenn-duskwhisper coming team',
    'hessa-rainsong coming team',
    'jory-dawnlight coming team',
    'corvin-blackmere coming team',
    'eskil-frostbrand coming team',
    'ivo-quickstep coming team',
    'kesh-ashgrove maybe team',
    'lio-brightwater coming team',
    'mardi-gloomfang coming reserve',
  ],
  onyxia: [
    'ashka-stonehide coming team',
    'brenn-duskwhisper coming team',
    'eskil-frostbrand maybe team',
    'dela-swiftmane coming team',
  ],
}

const raidSignups = Object.entries(signups).flatMap(([raid_id, lines]) =>
  lines.map((line, i) => {
    const [character_id, answer, placement, role] = line.split(' ')
    return {
      id: `${raid_id}-${i + 1}`,
      raid_id,
      character_id,
      player_id: ownerOf(character_id),
      answer,
      placement,
      role: role ?? null,
      reserve_order: i + 1,
      created_at: minutesAfter(MADE, i),
    }
  }),
)

const plans = [
  ['thursday', 'Thursday ten', 10, null, null, 'corvin-blackmere', 'Fire resistance gear for the last boss.', '2026-12-15'],
  ['hyjal-draft', 'Hyjal draft', 20, 3, 5, null, '', '2026-12-14'],
].map(([id, name, size, tanks, healers, leader_character_id, notes, changed], i) => ({
  id,
  name,
  size,
  tanks,
  healers,
  leader_character_id,
  notes,
  created_by: 'brenn',
  created_at: minutesAfter(MADE, i),
  updated_at: `${changed}T10:00:00.000Z`,
}))

// Plan, character, and for a placeholder its role, class and who fills it.
const planSlots: [string, string | null, string?, string?, string?][] = [
  ['thursday', 'ashka-stonehide'],
  ['thursday', 'fenna-thornbark'],
  ['thursday', 'brenn-duskwhisper'],
  ['thursday', 'hessa-rainsong', 'damage'],
  ['thursday', 'corvin-blackmere'],
  ['thursday', 'dela-mossfoot'],
  ['thursday', 'eskil-frostbrand'],
  ['thursday', null, 'damage', 'Rogue', 'Zib'],
  ['thursday', null, 'healer', 'Paladin'],
  ['hyjal-draft', 'ashka-stonehide'],
  ['hyjal-draft', 'gorm-ironvein', 'tank'],
  ['hyjal-draft', 'jory-dawnlight'],
]

// Raid evenings, one letter a day from Sunday: f free, m maybe, - busy.
// Dela's weeks alternate, and Kesh entered his in Perth time.
const evenings: [string, number, string][] = [
  ['ashka', 0, 'ffffmff'],
  ['brenn', 0, 'f-ff-ff'],
  ['corvin', 0, 'fm-ffff'],
  ['dela', 1, 'f-f-f-f'],
  ['dela', 2, '-fmf-f-'],
  ['eskil', 0, '-fffff-'],
  ['fenna', 0, 'ff-mfff'],
  ['gorm', 0, 'mff-ff-'],
  ['hessa', 0, 'f-f-fmf'],
  ['ivo', 0, 'fffff--'],
  ['jory', 0, '--ffmff'],
  ['kesh', 0, 'f-fffmf'],
  // A member. Best times leaves this out.
  ['lio', 0, 'fffffff'],
]

const availability = evenings.flatMap(([player_id, cycle_week, days]) =>
  [...days].flatMap((day, weekday) =>
    day === '-'
      ? []
      : // 7 pm to 11 pm.
        [38, 39, 40, 41, 42, 43, 44, 45].map((slot) => ({
          player_id,
          cycle_week,
          weekday,
          slot,
          level: day === 'm' ? 'maybe' : 'free',
          time_zone: player_id === 'kesh' ? 'Australia/Perth' : 'Australia/Adelaide',
          updated_at: '2026-12-10T00:00:00.000Z',
        })),
  ),
)

const pings = [
  ['dela', '2026-12-16T22:10:00.000Z', 'availability', null, null, null],
  ['jory', '2026-12-16T11:00:00.000Z', 'signup', 'team-a', 'jory-dawnlight', 'absent'],
  ['mardi', '2026-12-15T08:00:00.000Z', 'claim', null, 'mardi-gloomfang', null],
].map(([player_id, changed_at, kind, raid_id, character_id, answer], i) => ({
  id: `ping-${i + 1}`,
  player_id,
  changed_at,
  kind,
  raid_id,
  character_id,
  answer,
}))

// Dela has three new pings and two they have seen.
const yourPings: [string, string, string | null, string | null, string | null, boolean][] = [
  ['signup', '2026-12-17T00:40:00.000Z', 'team-a', 'coming reserve', 'coming team', false],
  ['cancelled', '2026-12-16T23:05:00.000Z', null, null, null, false],
  ['raid', '2026-12-16T10:00:00.000Z', 'onyxia', null, null, false],
  ['signup', '2026-12-15T09:20:00.000Z', 'hyjal', 'coming team', null, true],
  ['signup', '2026-12-15T09:00:00.000Z', 'onyxia', 'coming team', 'coming reserve', true],
]

const playerPings = yourPings.map(([kind, changed_at, raid_id, was, now, seen], i) => {
  const [was_answer = null, was_placement = null] = was?.split(' ') ?? []
  const [answer = null, placement = null] = now?.split(' ') ?? []
  const gone = kind === 'cancelled'
  return {
    id: `your-ping-${i + 1}`,
    player_id: 'dela',
    kind,
    raid_id,
    changed_at,
    seen_at: seen ? '2026-12-15T12:00:00.000Z' : null,
    was_answer,
    was_placement,
    answer,
    placement,
    instance: gone ? 'Barrow Deeps' : null,
    title: gone ? 'Team B' : null,
    starts_at: gone ? '2026-12-19T08:00:00.000Z' : null,
  }
})

const tables: Record<string, Row[]> = {
  players,
  characters,
  wow_classes: ['Druid', 'Hunter', 'Mage', 'Paladin', 'Priest', 'Rogue', 'Shaman', 'Warlock', 'Warrior'].map(
    (name, i) => ({ name, sort_order: i + 1 }),
  ),
  raid_instances: [
    { name: 'Barrow Deeps', size: 10, sort_order: 1 },
    { name: 'Hyjal Summit', size: 20, sort_order: 2 },
    { name: "Onyxia's Lair", size: 40, sort_order: 3 },
  ],
  raids,
  raid_signups: raidSignups,
  raid_placeholders: [
    { id: 'held-1', raid_id: 'team-a', class: 'Mage', role: 'damage', character_id: null, name: 'Zib', created_at: MADE },
    { id: 'held-2', raid_id: 'team-a', class: 'Priest', role: 'healer', character_id: null, name: null, created_at: MADE },
    { id: 'held-3', raid_id: 'onyxia', class: 'Warrior', role: 'tank', character_id: null, name: null, created_at: MADE },
  ],
  raid_plans: plans,
  raid_plan_slots: planSlots.map(([plan_id, character_id, role, wowClass, name], i) => ({
    id: `slot-${i + 1}`,
    plan_id,
    character_id,
    class: wowClass ?? null,
    role: role ?? null,
    name: name ?? null,
    created_at: minutesAfter(MADE, i),
  })),
  availability,
  availability_pings: pings,
  player_pings: playerPings,
  player_notes: [
    { player_id: 'lio', note: 'Pug from trade chat. Good on pulls.', updated_by: 'brenn', updated_at: MADE },
    { player_id: 'gorm', note: 'Happy to tank if we are short.', updated_by: 'ashka', updated_at: MADE },
  ],
  raid_notes: [{ raid_id: 'hyjal', note: 'Tentative' }],
  raid_signup_notes: [
    { signup_id: 'team-a-8', note: 'Late, starts at 8' },
    { signup_id: 'team-a-10', note: 'Only if we are short' },
  ],
  waiting_players: [{ player_id: 'nox', discord_username: 'noxhollow', added_by: 'brenn', added_at: MADE }],
}

// Every character has raided lately, except Kesh's warlock, which has dropped off the roster.
const activity = characters.map(({ id, name }) => {
  const gone = name === 'Kesh Oldbones'
  return {
    character_id: id,
    last_active: gone ? '2026-07-01T09:00:00Z' : '2026-12-10T09:00:00Z',
    hidden_from: gone ? '2026-10-21T09:00:00Z' : '2027-04-01T09:00:00Z',
    delete_from: gone ? '2027-04-21T09:00:00Z' : '2027-10-01T09:00:00Z',
  }
})

// What the database fills in when an insert leaves a column out.
const defaults: Record<string, Row> = {
  raid_signups: { placement: 'reserve', role: null, reserve_order: 99 },
  raid_plan_slots: { character_id: null, class: null, role: null, name: null },
}

/** Each change and database function call, in order, so a test can check what a click did. */
const calls: unknown[] = []
Object.assign(window, { fakeCalls: calls })

let added = 0

class Query implements PromiseLike<Result> {
  private readonly table: string
  private columns = '*'
  private head = false
  private one = false
  private max = Infinity
  private filters: ((row: Row) => boolean)[] = []
  private sorts: [string, boolean][] = []
  private write: (() => Row[]) | null = null

  constructor(table: string) {
    this.table = table
  }

  select(columns = '*', options?: { head?: boolean }) {
    this.columns = columns
    this.head = Boolean(options?.head)
    return this
  }

  eq(column: string, value: unknown) {
    return this.where((row) => row[column] === value)
  }

  is(column: string, value: null) {
    return this.eq(column, value)
  }

  in(column: string, values: unknown[]) {
    return this.where((row) => values.includes(row[column]))
  }

  gt(column: string, value: string) {
    return this.where((row) => String(row[column]) > value)
  }

  gte(column: string, value: string) {
    return this.where((row) => String(row[column]) >= value)
  }

  lt(column: string, value: string) {
    return this.where((row) => String(row[column]) < value)
  }

  lte(column: string, value: string) {
    return this.where((row) => String(row[column]) <= value)
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.sorts.push([column, options?.ascending ?? true])
    return this
  }

  limit(n: number) {
    this.max = n
    return this
  }

  single() {
    this.one = true
    return this
  }

  maybeSingle() {
    return this.single()
  }

  insert(values: Row | Row[]) {
    this.write = () => {
      calls.push({ table: this.table, insert: values })
      const rows = [values].flat().map((v) => ({
        id: `added-${++added}`,
        created_at: new Date().toISOString(),
        ...defaults[this.table],
        ...v,
      }))
      this.rows().push(...rows)
      return rows
    }
    return this
  }

  /** Adds a row, or changes the one with the same key. The key is the table's one id column. */
  upsert(values: Row) {
    this.write = () => {
      calls.push({ table: this.table, upsert: values })
      const key = ['raid_id', 'signup_id', 'player_id'].find((id) => id in values)!
      const old = this.rows().find((row) => row[key] === values[key])
      if (old) return [Object.assign(old, values)]
      this.rows().push(values)
      return [values]
    }
    return this
  }

  update(changes: Row) {
    this.write = () => {
      const rows = this.rows().filter(this.matches)
      calls.push({ table: this.table, update: changes, rows: rows.map((row) => row.id) })
      return rows.map((row) => Object.assign(row, changes))
    }
    return this
  }

  then<A = Result, B = never>(
    resolve?: ((result: Result) => A | PromiseLike<A>) | null,
    reject?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve().then(() => this.run()).then(resolve, reject)
  }

  private where(test: (row: Row) => boolean) {
    this.filters.push(test)
    return this
  }

  private matches = (row: Row) => this.filters.every((test) => test(row))

  private rows() {
    return (tables[this.table] ??= [])
  }

  private run(): Result {
    let rows = this.write ? this.write() : this.rows().filter(this.matches)
    for (const [column, ascending] of this.sorts.toReversed()) {
      rows = rows.toSorted((a, b) => compare(a[column], b[column]) * (ascending ? 1 : -1))
    }
    rows = rows.slice(0, this.max).map((row) => this.pick(row))
    if (this.head) return { data: null, error: null, count: rows.length }
    return { data: this.one ? (rows[0] ?? null) : rows, error: null }
  }

  /** The columns asked for, with a signup's character when the select names it. */
  private pick(row: Row): Row {
    const out: Row = {}
    for (const column of this.columns.split(',').map((c) => c.trim())) {
      if (column === '*') Object.assign(out, row)
      else if (column === 'character:characters(*)') out.character = characters.find((c) => c.id === row.character_id)
      else out[column] = row[column]
    }
    return out
  }
}

/** Nulls last, as Postgres sorts them. */
function compare(a: unknown, b: unknown): number {
  if (a === b) return 0
  if (a === null || a === undefined) return 1
  if (b === null || b === undefined) return -1
  return a < b ? -1 : 1
}

function minutesAfter(time: string, minutes: number): string {
  return new Date(new Date(time).getTime() + minutes * 60_000).toISOString()
}

function session() {
  const id = localStorage.getItem('e2e-player')
  return id ? { user: { id }, access_token: 'e2e' } : null
}

export const isConfigured = true

export const supabase = {
  from: (table: string) => new Query(table),
  rpc: async (name: string, args?: Row) => {
    if (name === 'character_activity') return { data: activity, error: null }
    calls.push({ rpc: name, args })
    if (name === 'set_raid_notes') Object.assign(raids.find((r) => r.id === args?.raid) ?? {}, { notes: args?.new_notes })
    return { data: null, error: null }
  },
  auth: {
    getSession: async () => ({ data: { session: session() }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signInWithOAuth: async () => ({ data: {}, error: null }),
    signOut: async () => ({ error: null }),
  },
}
