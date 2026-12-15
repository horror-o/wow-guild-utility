import { useMemo, useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { ClassPicker } from '../components/ClassPicker'
import { RoleIcon } from '../components/Icons'
import { PageLoading } from '../components/Loading'
import { PlanNotes, RenameForm, UseForRaid } from '../components/PlanForms'
import { Bench, OpenSlot, PlanSlot } from '../components/PlanSlots'
import { RoleMix } from '../components/RoleMix'
import { SandTable } from '../components/SandTable'
import { Segmented } from '../components/Segmented'
import { TeamCount } from '../components/TeamCount'
import { WaxSeal } from '../components/WaxSeal'
import { RAID_ROLES, ROLE_WORDS, describeSaveError, rolesOf } from '../lib/characters'
import { useMediaQuery, usePageTitle } from '../lib/hooks'
import { canPlanRaids } from '../lib/permissions'
import { isPlaceholder } from '../lib/placeholders'
import {
  PLAN_SIZES,
  candidates,
  classesFor,
  copyName,
  lastChanged,
  placeholderRole,
  planSummary,
  planTeam,
  storedRole,
} from '../lib/plans'
import { composition, formation, pinKey, playedRole, raidComposition, raidPath, rowWidth, sceneFor } from '../lib/raids'
import { supabase } from '../lib/supabase'
import type { Character, RaidPlan, RaidRole, SignupWithCharacter } from '../lib/types'
import { usePlans } from '../lib/usePlans'

const ROLE_FILTERS: { value: RaidRole | null; label: ReactNode }[] = [
  { value: null, label: 'All' },
  ...RAID_ROLES.map((r) => ({
    value: r,
    label: (
      <>
        <RoleIcon role={r} size={14} />
        <span className="visually-hidden">{ROLE_WORDS[r].label}</span>
      </>
    ),
  })),
]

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
              <Segmented
                className="small"
                label="Raid size"
                options={PLAN_SIZES.map((size) => ({ value: size, label: size, disabled: size < team.length }))}
                value={plan.size}
                busy={busy}
                onChange={(size) => void updatePlan({ size, tanks: null, healers: null })}
              />
              <TeamCount
                placed={summary.placed}
                size={summary.size}
                placeholders={placeholders.size}
                issues={summary.issues}
              />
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
                    (ok) => ok && navigate(raidPath(raid)),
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
                  <PlanSlot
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
                  <OpenSlot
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
                <Segmented className="small" label="Show role" options={ROLE_FILTERS} value={filter} onChange={setFilter} />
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
