import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { ClassPicker } from '../components/ClassPicker'
import { PlaceholderName } from '../components/PlaceholderName'
import { RoleIcon } from '../components/Icons'
import { PageLoading } from '../components/Loading'
import { RoleMix } from '../components/RoleMix'
import { SandTable } from '../components/SandTable'
import { Token } from '../components/Token'
import { WaxSeal } from '../components/WaxSeal'
import { describeSaveError, rolesOf } from '../lib/characters'
import { useMediaQuery, usePageTitle } from '../lib/hooks'
import { classKey } from '../lib/icons'
import { canPlanRaids } from '../lib/permissions'
import {
  PLAN_SIZES,
  candidates,
  classesFor,
  copyName,
  isPlaceholder,
  lastChanged,
  placeholderRole,
  planSummary,
  planTeam,
  storedRole,
} from '../lib/plans'
import {
  classRoles,
  composition,
  formation,
  pinKey,
  playedRole,
  raidComposition,
  rowWidth,
  sceneFor,
  switchRoles,
} from '../lib/raids'
import { supabase } from '../lib/supabase'
import { RAID_LENGTH_MS, dayKey, formatShortTime, localToday, monthName, weekStart, weekdayName } from '../lib/time'
import type { Character, Raid, RaidPlan, RaidRole, SignupWithCharacter } from '../lib/types'
import { usePlans } from '../lib/usePlans'

const ROLE_LABEL = { tank: 'Tank', healer: 'Healer', damage: 'Damage' } as const
const ROLE_WANTED = { tank: 'tank', healer: 'healer', damage: 'damage dealer' } as const
const ROLE_FILTERS: (RaidRole | null)[] = [null, 'tank', 'healer', 'damage']

type SaveError = { code?: string; message: string }
type Work = () => PromiseLike<{ error: SaveError | null }>

function describePlanError(error: SaveError): string {
  if (error.code === '23505') return 'Already in the plan.'
  return describeSaveError(error)
}

export function PlansPage() {
  usePageTitle('Raid plans')
  const { player, loading } = useAuth()
  const allowed = canPlanRaids(player?.role)
  if (loading) return <PageLoading title="Raid plans" />
  if (!allowed) return <Navigate to="/" replace />
  return <Planner />
}

function Planner() {
  const narrow = useMediaQuery('(max-width: 640px)')
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { plans, slots, characters, hidden, players, classes, loading, error, reload } = usePlans(true)
  // Characters that stopped raiding stay on plans they are in, but aren't offered for new places.
  const pickable = useMemo(() => characters.filter((c) => !hidden.has(c.id)), [characters, hidden])
  // The shelf keeps the order plans were made in. With none picked, open the one changed last.
  const plan = plans.find((p) => p.id === params.get('plan')) ?? lastChanged(plans)

  const [selection, setSelection] = useState<{ plan: string; key: string | null }>({ plan: '', key: null })
  const [note, setNote] = useState<{ plan: string; text: string | null }>({ plan: '', text: null })
  const [renaming, setRenaming] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [filter, setFilter] = useState<RaidRole | null>(null)
  const [busy, setBusy] = useState(false)
  const selected = selection.plan === plan?.id ? selection.key : null
  const message = note.plan === plan?.id ? note.text : null
  const setSelected = (key: string | null) => setSelection({ plan: plan?.id ?? '', key })

  const byId = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters])
  const playerName = (id: string) => players.find((p) => p.id === id)?.display_name ?? 'Someone'
  const planSlots = slots.filter((s) => s.plan_id === plan?.id)
  const team = planTeam(planSlots, byId)
  const placeholders = new Set(team.filter(isPlaceholder).map((s) => s.id))
  const want = plan ? raidComposition(plan) : composition(10)
  const summary = plan ? planSummary(plan, team, want, playerName) : null
  const table = formation(team, summary?.open ?? composition(10), rowWidth(plan?.size ?? 10, narrow))
  const chosen = table.pins.find((p) => pinKey(p) === selected)
  const full = plan ? team.length >= plan.size : true
  const leader = plan ? team.find((s) => s.character_id === plan.leader_character_id) : undefined
  const classNames = classes.map((c) => c.name)

  async function run(...steps: Work[]) {
    setBusy(true)
    let failed: SaveError | null = null
    for (const step of steps) {
      const { error: e } = await step()
      if (e) {
        failed = e
        break
      }
    }
    setNote({ plan: plan?.id ?? '', text: failed ? describePlanError(failed) : null })
    await reload()
    setBusy(false)
    return !failed
  }

  function open(id: string) {
    const p = new URLSearchParams(params)
    p.set('plan', id)
    setParams(p, { replace: true })
  }

  const updatePlan = (changes: Partial<RaidPlan>) => run(() => supabase.from('raid_plans').update(changes).eq('id', plan!.id))
  const addCharacter = (c: Character, role: RaidRole = c.role) =>
    run(() =>
      supabase.from('raid_plan_slots').insert({ plan_id: plan!.id, character_id: c.id, role: storedRole(c, role) }),
    )
  const addPlaceholder = (className: string, role: RaidRole) =>
    run(() => supabase.from('raid_plan_slots').insert({ plan_id: plan!.id, class: className, role }))
  const remove = (s: SignupWithCharacter) =>
    run(
      () => supabase.from('raid_plan_slots').delete().eq('id', s.id),
      ...(s.character_id && s.character_id === plan?.leader_character_id
        ? [() => supabase.from('raid_plans').update({ leader_character_id: null }).eq('id', plan!.id)]
        : []),
    )
  const setRole = (s: SignupWithCharacter, role: RaidRole) =>
    run(() =>
      supabase
        .from('raid_plan_slots')
        .update({ role: isPlaceholder(s) ? role : storedRole(s.character, role) })
        .eq('id', s.id),
    )
  // A placeholder handed to a real character keeps its role where the character plays it.
  const fill = (s: SignupWithCharacter, c: Character) => {
    const role = rolesOf(c).includes(playedRole(s)) ? playedRole(s) : c.role
    return run(() =>
      supabase
        .from('raid_plan_slots')
        .update({ character_id: c.id, class: null, role: storedRole(c, role), name: null })
        .eq('id', s.id),
    )
  }

  async function newPlan() {
    setBusy(true)
    const { data, error: e } = await supabase
      .from('raid_plans')
      .insert({ name: `Plan ${plans.length + 1}`, size: 10 })
      .select('id')
      .single()
    await reload()
    setBusy(false)
    if (e || !data) return setNote({ plan: plan?.id ?? '', text: e ? describePlanError(e) : null })
    open(data.id)
    setRenaming(data.id)
  }

  async function copyPlan() {
    if (!plan) return
    setBusy(true)
    const { data, error: e } = await supabase
      .from('raid_plans')
      .insert({
        name: copyName(plan.name),
        size: plan.size,
        tanks: plan.tanks,
        healers: plan.healers,
        leader_character_id: plan.leader_character_id,
        notes: plan.notes,
      })
      .select('id')
      .single()
    let failed: SaveError | null = e
    if (data && planSlots.length > 0) {
      const { error: placesError } = await supabase
        .from('raid_plan_slots')
        .insert(planSlots.map((s) => ({ plan_id: data.id, character_id: s.character_id, class: s.class, role: s.role, name: s.name })))
      // A copy without its places is no copy: take it away again.
      if (placesError) {
        failed = placesError
        await supabase.from('raid_plans').delete().eq('id', data.id)
      }
    }
    await reload()
    setBusy(false)
    if (failed || !data) return setNote({ plan: plan.id, text: failed ? `Couldn't copy the plan. ${describePlanError(failed)}` : null })
    open(data.id)
  }

  async function deletePlan() {
    if (!plan) return
    const ok = await run(() => supabase.from('raid_plans').delete().eq('id', plan.id))
    if (ok) {
      setDeleting(null)
      const p = new URLSearchParams(params)
      p.delete('plan')
      setParams(p, { replace: true })
    }
  }

  return (
    <div className="raids planner">
      <section className="loch-hero" aria-label={plan ? `${plan.name} line-up` : 'Line-up'}>
        <SandTable
          board={plan?.id ?? 'empty'}
          formation={table}
          selected={selected}
          onSelect={(key) => setSelected(selected === key ? null : key)}
          leaderId={leader?.player_id ?? null}
          preview={!plan}
          placeholders={placeholders}
          waiting={loading}
          scene={sceneFor(plan?.size)}
        />

        <section className="raid-card" aria-live="polite">
          <WaxSeal />
          {plan && summary ? (
            <>
              {renaming === plan.id ? (
                <RenameForm
                  name={plan.name}
                  busy={busy}
                  onCancel={() => setRenaming(null)}
                  onSave={(name) => void updatePlan({ name }).then((ok) => ok && setRenaming(null))}
                />
              ) : (
                <h1 className="raid-title">
                  {plan.name}
                  <span className="instance">Raid plan{leader ? `, led by ${leader.character.name}` : ''}</span>
                </h1>
              )}
              <div className="segmented small" role="group" aria-label="Raid size">
                {PLAN_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={plan.size === size}
                    disabled={busy || size < team.length}
                    onClick={() => plan.size !== size && void updatePlan({ size, tanks: null, healers: null })}
                  >
                    {size}
                  </button>
                ))}
              </div>
              <div>
                <span className="raid-count">
                  {summary.placed} of {summary.size}
                </span>
                {placeholders.size > 0 && (
                  <span className="meta">
                    {placeholders.size} {placeholders.size === 1 ? 'placeholder' : 'placeholders'}
                  </span>
                )}
                {summary.issues.length > 0 && (
                  <ul className="issues">
                    {summary.issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                )}
              </div>
              <RoleMix
                want={summary.want}
                custom={plan.tanks != null}
                busy={busy}
                onChange={(mix) => void updatePlan({ tanks: mix?.tanks ?? null, healers: mix?.healers ?? null })}
              />
              <UseForRaid
                key={plan.id}
                plan={plan}
                busy={busy}
                onUse={(raid) =>
                  void run(() => supabase.rpc('apply_plan_to_raid', { plan: plan.id, raid: raid.id })).then(
                    (ok) => ok && navigate(raidLink(raid)),
                  )
                }
              />
              <div className="plan-tools">
                {deleting === plan.id ? (
                  <>
                    <button type="button" className="button danger small" disabled={busy} onClick={() => void deletePlan()}>
                      Delete {plan.name}
                    </button>
                    <button type="button" className="link-button" onClick={() => setDeleting(null)}>
                      Keep it
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="link-button" disabled={busy} onClick={() => setRenaming(plan.id)}>
                      Rename
                    </button>
                    <button type="button" className="link-button" disabled={busy} onClick={() => void copyPlan()}>
                      Copy
                    </button>
                    <button type="button" className="link-button" disabled={busy} onClick={() => setDeleting(plan.id)}>
                      Delete
                    </button>
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <h1 className="raid-title">Raid plans</h1>
              <p className="raid-when">{loading ? '' : 'No plans yet.'}</p>
              {!loading && (
                <button type="button" className="button" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={() => void newPlan()}>
                  New plan
                </button>
              )}
            </>
          )}
        </section>
      </section>

      {plans.length > 0 && (
        <nav className="route" aria-label="Plans">
          <div className="route-inner">
            <h2 className="plan-shelf-title">Plans</h2>
            <ul className="plan-shelf">
              {plans.map((p) => {
                const count = slots.filter((s) => s.plan_id === p.id).length
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="plan-tab"
                      aria-current={p.id === plan?.id}
                      onClick={() => open(p.id)}
                    >
                      <span className="peg-seat">
                        <span className="peg">
                          <span>{p.size}</span>
                        </span>
                      </span>
                      <span className="plan-tab-name">{p.name}</span>
                      <span className="meta">
                        {count} of {p.size}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className="route-tools">
              <button type="button" className="button" disabled={busy} onClick={() => void newPlan()}>
                New plan
              </button>
            </div>
          </div>
        </nav>
      )}

      <div className="loch-below">
        {(message || error) && (
          <p className="error" role="status" style={{ marginTop: 12 }}>
            {message ?? error}
          </p>
        )}

        {plan && (
          <div className="table-notes">
            {chosen && (
              <section className="focus-card" aria-label="Selected">
                {chosen.kind === 'player' ? (
                  <Chosen
                    key={chosen.signup.id}
                    entry={chosen.signup}
                    role={chosen.role}
                    placeholder={isPlaceholder(chosen.signup)}
                    isLeader={chosen.signup.character_id === plan.leader_character_id && !isPlaceholder(chosen.signup)}
                    player={chosen.signup.player_id ? playerName(chosen.signup.player_id) : ''}
                    fillWith={candidates(pickable, team, null).plays.filter((c) => c.class === chosen.signup.character.class)}
                    busy={busy}
                    onRole={(r) => void setRole(chosen.signup, r)}
                    savedName={planSlots.find((s) => s.id === chosen.signup.id)?.name ?? ''}
                    onName={(name) => void run(() => supabase.from('raid_plan_slots').update({ name }).eq('id', chosen.signup.id))}
                    onLead={(on) => void updatePlan({ leader_character_id: on ? chosen.signup.character_id : null })}
                    onFill={(c) => void fill(chosen.signup, c)}
                    onRemove={() => void remove(chosen.signup).then(() => setSelected(null))}
                  />
                ) : (
                  <OpenPlace
                    role={chosen.role}
                    found={candidates(pickable, team, chosen.role)}
                    classes={classesFor(chosen.role, classNames)}
                    playerName={playerName}
                    busy={busy}
                    onAdd={(c) => void addCharacter(c, chosen.role).then(() => setSelected(null))}
                    onPlaceholder={(name) => void addPlaceholder(name, chosen.role).then(() => setSelected(null))}
                  />
                )}
              </section>
            )}

            <section aria-labelledby="bench-title">
              <div className="bench-head">
                <div id="bench-title" className="section-label">
                  Roster
                </div>
                <div className="segmented small" role="group" aria-label="Show role">
                  {ROLE_FILTERS.map((r) => (
                    <button key={r ?? 'all'} type="button" aria-pressed={filter === r} onClick={() => setFilter(r)}>
                      {r ? <RoleIcon role={r} size={14} /> : null}
                      {r ? <span className="visually-hidden">{ROLE_LABEL[r]}</span> : 'All'}
                    </button>
                  ))}
                </div>
              </div>
              <Bench
                list={candidates(pickable, team, filter).plays}
                playerName={playerName}
                busy={busy || full}
                onAdd={(c) => void addCharacter(c)}
              />
              <div className="section-label" style={{ marginTop: 18 }}>
                Placeholders
              </div>
              <ClassPicker
                classes={filter ? classesFor(filter, classNames) : classNames}
                busy={busy || full}
                label={(name) => `Add a placeholder ${name}`}
                onPick={(name) => void addPlaceholder(name, filter ?? placeholderRole(name, summary?.open ?? want))}
              />
            </section>

            <PlanNotes key={plan.id} notes={plan.notes} onSave={(notes) => void updatePlan({ notes })} />
          </div>
        )}
      </div>
    </div>
  )
}

/** The raids page address of a raid. */
function raidLink(raid: Pick<Raid, 'id' | 'starts_at'>): string {
  return `/?week=${dayKey(weekStart(localToday(new Date(raid.starts_at))))}&raid=${raid.id}`
}

/** A raid in a short list: "Sat 12 Dec, Team B, 8 pm". */
function raidOption(raid: Pick<Raid, 'title' | 'starts_at'>): string {
  const start = new Date(raid.starts_at)
  const day = localToday(start)
  return `${weekdayName(day).slice(0, 3)} ${day.d} ${monthName(day.m).slice(0, 3)}, ${raid.title}, ${formatShortTime(start)}`
}

/** Pick an upcoming raid of the plan's size and make its team match the plan. */
function UseForRaid({ plan, busy, onUse }: { plan: RaidPlan; busy: boolean; onUse: (raid: Raid) => void }) {
  const [open, setOpen] = useState(false)
  const [raids, setRaids] = useState<Raid[] | null>(null)
  const [picked, setPicked] = useState('')

  useEffect(() => {
    if (!open) return
    void supabase
      .from('raids')
      .select('*')
      .eq('size', plan.size)
      .gte('starts_at', new Date(Date.now() - RAID_LENGTH_MS).toISOString())
      .order('starts_at')
      .limit(20)
      .then(({ data }) => setRaids((data ?? []) as Raid[]))
  }, [open, plan.size])

  if (!open) {
    return (
      <button type="button" className="button small" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={() => setOpen(true)}>
        Use for a raid
      </button>
    )
  }
  const raid = raids?.find((r) => r.id === picked) ?? raids?.[0]
  return (
    <div className="plan-use">
      {raids === null ? null : raids.length === 0 ? (
        <p className="hint">No {plan.size} player raids coming up.</p>
      ) : (
        <>
          <label>
            Raid
            <select value={raid?.id ?? ''} onChange={(e) => setPicked(e.target.value)}>
              {raids.map((r) => (
                <option key={r.id} value={r.id}>
                  {raidOption(r)}
                </option>
              ))}
            </select>
          </label>
          <p className="hint">This plan replaces the raid's team.</p>
        </>
      )}
      <div className="plan-tools">
        {raid && (
          <button type="button" className="button small" disabled={busy} onClick={() => onUse(raid)}>
            Use plan
          </button>
        )}
        <button type="button" className="link-button" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  )
}

function RenameForm({
  name,
  busy,
  onSave,
  onCancel,
}: {
  name: string
  busy: boolean
  onSave: (name: string) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(name)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = value.trim()
    if (trimmed) onSave(trimmed)
  }
  return (
    <form className="plan-rename" onSubmit={submit}>
      <label className="visually-hidden" htmlFor="plan-name">
        Plan name
      </label>
      <input
        id="plan-name"
        value={value}
        maxLength={40}
        autoFocus
        onFocus={(e) => e.target.select()}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      />
      <div className="plan-tools">
        <button type="submit" className="button small" disabled={busy || !value.trim()}>
          Save
        </button>
        <button type="button" className="link-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function Chosen({
  entry,
  role,
  placeholder,
  isLeader,
  player,
  fillWith,
  busy,
  onRole,
  savedName,
  onName,
  onLead,
  onFill,
  onRemove,
}: {
  entry: SignupWithCharacter
  role: RaidRole
  placeholder: boolean
  isLeader: boolean
  player: string
  /** Characters of the same class who could take a placeholder's place. */
  fillWith: Character[]
  busy: boolean
  onRole: (role: RaidRole) => void
  /** A placeholder's typed name, such as a pug's. */
  savedName: string
  onName: (name: string | null) => void
  onLead: (on: boolean) => void
  onFill: (c: Character) => void
  onRemove: () => void
}) {
  const c = entry.character
  const roles = placeholder ? classRoles(c.class) : switchRoles(entry)
  return (
    <>
      <div className="focus-who" data-class={classKey(c.class)}>
        <Token className={c.class} size="medium" ghost={placeholder} />
        <div>
          <div className="display">{placeholder && !savedName ? 'Placeholder' : c.name}</div>
          <div className="meta">
            {c.spec && !placeholder ? `${c.spec} ` : ''}
            {c.class}
          </div>
        </div>
      </div>
      {placeholder && <PlaceholderName saved={savedName} onSave={onName} />}
      <dl className="facts">
        <dt>Role</dt>
        <dd>
          {roles.length > 1 ? (
            <div className="segmented small" role="group" aria-label="Role in this plan">
              {roles.map((r) => (
                <button key={r} type="button" aria-pressed={role === r} disabled={busy} onClick={() => role !== r && onRole(r)}>
                  <RoleIcon role={r} size={14} />
                  {ROLE_LABEL[r]}
                </button>
              ))}
            </div>
          ) : (
            ROLE_LABEL[role]
          )}
        </dd>
        {!placeholder && (
          <>
            <dt>Player</dt>
            <dd>{player}</dd>
            {!c.ready_for_raids && (
              <>
                <dt>Ready</dt>
                <dd style={{ color: 'var(--maybe)' }}>Not yet</dd>
              </>
            )}
          </>
        )}
      </dl>
      {placeholder && fillWith.length > 0 && (
        <div>
          <div className="meta">Fill with</div>
          <ul className="plain fill-list">
            {fillWith.map((f) => (
              <li key={f.id} data-class={classKey(f.class)}>
                <button type="button" className="link-button class-colour" disabled={busy} onClick={() => onFill(f)}>
                  {f.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="plan-tools">
        {!placeholder && (
          <button type="button" className="button quiet small" disabled={busy} onClick={() => onLead(!isLeader)}>
            {isLeader ? 'Remove as leader' : 'Make leader'}
          </button>
        )}
        <button type="button" className="button quiet small" disabled={busy} onClick={onRemove}>
          Take out
        </button>
      </div>
    </>
  )
}

function OpenPlace({
  role,
  found,
  classes,
  playerName,
  busy,
  onAdd,
  onPlaceholder,
}: {
  role: RaidRole
  found: { plays: Character[]; could: Character[] }
  classes: string[]
  playerName: (id: string) => string
  busy: boolean
  onAdd: (c: Character) => void
  onPlaceholder: (className: string) => void
}) {
  return (
    <>
      <div className="focus-who">
        <Token size="medium" />
        <div>
          <div className="display">Open place</div>
          <div className="meta">{ROLE_WANTED[role]} wanted</div>
        </div>
      </div>
      {found.plays.length === 0 && found.could.length === 0 ? (
        <p className="hint">Nobody left who can play this.</p>
      ) : (
        <Bench list={[...found.plays, ...found.could]} switchTo={role} playerName={playerName} busy={busy} onAdd={onAdd} />
      )}
      <ClassPicker classes={classes} busy={busy} label={(name) => `Add a placeholder ${name} ${ROLE_WANTED[role]}`} onPick={onPlaceholder} />
    </>
  )
}

/** Characters not in the plan yet, with an Add button each. */
function Bench({
  list,
  switchTo,
  playerName,
  busy,
  onAdd,
}: {
  list: Character[]
  /** The role they'd play if added, when it isn't their own. */
  switchTo?: RaidRole
  playerName: (id: string) => string
  busy: boolean
  onAdd: (c: Character) => void
}) {
  if (list.length === 0) return <p className="hint">Everyone is in.</p>
  return (
    <ul className="plain bench">
      {list.map((c) => {
        const role = switchTo ?? c.role
        return (
          <li key={c.id} className="reserve" data-class={classKey(c.class)}>
            <Token className={c.class} size="small" />
            <span className="name">
              <strong>{c.name}</strong>{' '}
              <span className="meta">
                <RoleIcon role={role} size={13} /> <span className="visually-hidden">{ROLE_LABEL[role]}</span>
                {playerName(c.owner_id)}
              </span>
              {role !== c.role && <em> as {ROLE_WANTED[role]}</em>}
              {!c.ready_for_raids && <em> not ready</em>}
            </span>
            <button type="button" className="button quiet small" disabled={busy} onClick={() => onAdd(c)}>
              Add
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function PlanNotes({ notes, onSave }: { notes: string; onSave: (notes: string) => void }) {
  const [value, setValue] = useState(notes)
  return (
    <section aria-labelledby="plan-notes-title">
      <label id="plan-notes-title" className="section-label" htmlFor="plan-notes">
        Notes
      </label>
      <textarea
        id="plan-notes"
        className="plan-notes"
        rows={6}
        maxLength={2000}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => value !== notes && onSave(value)}
      />
    </section>
  )
}
