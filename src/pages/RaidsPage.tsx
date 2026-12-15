import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { ClassPicker } from '../components/ClassPicker'
import { MusterRoll } from '../components/MusterRoll'
import { PlaceholderName } from '../components/PlaceholderName'
import { ARROW_LEFT, ARROW_RIGHT, Icon } from '../components/Icons'
import { RaidEditor } from '../components/RaidEditor'
import { RoleMix } from '../components/RoleMix'
import { RoleSwitch } from '../components/RoleSwitch'
import { SandTable } from '../components/SandTable'
import { Segmented } from '../components/Segmented'
import { SignupBox } from '../components/SignupBox'
import { Token } from '../components/Token'
import { Walkthrough, type Scene, type Tour } from '../components/Walkthrough'
import { WaxSeal } from '../components/WaxSeal'
import { ROLE_WORDS, classRoles, describeSaveError, sortCharacters } from '../lib/characters'
import { useMediaQuery, useNow, usePageTitle } from '../lib/hooks'
import { classKey } from '../lib/icons'
import { isPlaceholder, raidPlaceholderEntries, swapCandidates } from '../lib/placeholders'
import { classesFor } from '../lib/plans'
import { canManageRaids, canManageTeams } from '../lib/permissions'
import {
  ANSWERS,
  ANSWER_LABEL,
  composition,
  firstReserveFor,
  firstReserveWhoCould,
  formation,
  mainTankOf,
  pinKey,
  playedRole,
  raidComposition,
  reserveList,
  reserveRoll,
  rowWidth,
  sceneFor,
  switchRoles,
  tankDuty,
  teamSummary,
  type TankDuty,
} from '../lib/raids'
import { supabase } from '../lib/supabase'
import {
  RAID_LENGTH_MS,
  addDays,
  countdown,
  dayKey,
  formatRaidTime,
  zoneLabel,
  formatShortTime,
  formatWeek,
  localParts,
  localToday,
  landingWeek,
  parseDayKey,
  sameDay,
  weekStart,
  weekdayName,
} from '../lib/time'
import type { Character, Raid, RaidPlaceholder, RaidRole, SignupAnswer, SignupPlacement, SignupWithCharacter } from '../lib/types'
import { useNextRaidStart } from '../lib/useNextRaid'
import { useClasses } from '../lib/useClasses'
import { useRaidWeek } from '../lib/useRaidWeek'
import { PRACTICE_ID, find, markWalkthroughSeen, practiceSignup, pressWord, seenWalkthrough, withPractice } from '../lib/walkthrough'
import { count, listed } from '../lib/words'

const DUTY_LABEL = { main: 'Main tank', off: 'Off tank' } as const

/** Someone signed up, on the map or in the reserves. Leaders can change their role and say if they are coming. */
function SignupCard({
  signup,
  role,
  reservePlace,
  playerName,
  leader,
  leads,
  busy,
  full,
  duty,
  onRole,
  onDuty,
  onAnswer,
  onReserve,
  onPlace,
}: {
  signup: SignupWithCharacter
  role: RaidRole
  /** Main or off tank, for a tank in the team once a main tank is picked. */
  duty?: TankDuty | null
  /** Their number in the reserves, or 0 on the map or when they can't make it. */
  reservePlace?: number
  playerName: string
  leader: boolean
  leads: boolean
  busy: boolean
  full: boolean
  onRole: (role: RaidRole) => void
  /** Leaders make a tank in the team the main tank, or an off tank. */
  onDuty?: (main: boolean) => void
  onAnswer: (answer: SignupAnswer) => void
  onReserve?: () => void
  onPlace?: () => void
}) {
  // Leaders can switch them to any role picked for the character.
  const roles = leads ? switchRoles(signup) : []
  const out = signup.answer === 'absent'
  const picksDuty = Boolean(leads && onDuty && role === 'tank')
  return (
    <>
      <div className="focus-who" data-class={classKey(signup.character.class)}>
        <Token className={signup.character.class} size="medium" />
        <div>
          <div className="display">{signup.character.name}</div>
          <div className="meta">
            {signup.character.spec ? `${signup.character.spec} ` : ''}
            {signup.character.class}
          </div>
        </div>
      </div>
      <dl className="facts">
        <dt>Role</dt>
        <dd>
          {duty && !picksDuty && roles.length < 2 ? (
            DUTY_LABEL[duty]
          ) : (
            <RoleSwitch label="Role in this raid" roles={roles} role={role} busy={busy} onRole={onRole} />
          )}
          {picksDuty && (
            <Segmented
              className="small duty-pick"
              label="Main or off tank"
              options={(['main', 'off'] as const).map((d) => ({ value: d, label: DUTY_LABEL[d] }))}
              value={duty ?? null}
              busy={busy}
              onChange={(d) => onDuty?.(d === 'main')}
            />
          )}
          {leader && (roles.length > 1 || picksDuty ? <span className="role-note">Raid leader</span> : ', raid leader')}
        </dd>
        <dt>Signup</dt>
        <dd>
          {leads ? (
            <Segmented
              className="small"
              label={`Is ${signup.character.name} coming?`}
              options={ANSWERS}
              value={signup.answer}
              busy={busy}
              onChange={onAnswer}
            />
          ) : (
            <span className={`answer-${signup.answer}`}>{ANSWER_LABEL[signup.answer]}</span>
          )}
        </dd>
        <dt>Place</dt>
        <dd>{signup.placement === 'team' ? 'In the team' : reservePlace ? `Reserve ${reservePlace}` : 'Reserves'}</dd>
        <dt>Player</dt>
        <dd>{playerName}</dd>
      </dl>
      {leads && onReserve && (
        <button
          type="button"
          className="button quiet small"
          style={{ alignSelf: 'flex-start' }}
          disabled={busy}
          onClick={onReserve}
        >
          Move to reserves
        </button>
      )}
      {leads && onPlace && (
        <button
          type="button"
          className="button quiet small"
          style={{ alignSelf: 'flex-start' }}
          disabled={busy || full || out}
          onClick={onPlace}
        >
          Add to the team
        </button>
      )}
    </>
  )
}

/** The walkthrough's practice signup, once the hand has signed up. */
interface Practice {
  signup: SignupWithCharacter | null
}

/** The next raid that hasn't finished, or the last one of the week. */
function defaultRaid(raids: Raid[], now: Date): Raid | undefined {
  return raids.find((r) => new Date(r.starts_at).getTime() + RAID_LENGTH_MS > now.getTime()) ?? raids.at(-1)
}

export function RaidsPage() {
  const { session, player, signIn } = useAuth()
  const now = useNow()
  const narrow = useMediaQuery('(max-width: 640px)')
  const [params, setParams] = useSearchParams()
  const today = localToday(now)
  // A week in the address wins. Otherwise open on the next raid if it is soon, so nobody lands on an empty week.
  const asked = parseDayKey(params.get('week'))
  const nextRaid = useNextRaidStart(!asked)
  const landing = asked ? weekStart(asked) : nextRaid === undefined ? null : landingWeek(nextRaid, now)
  const week = landing ?? weekStart(today)
  const { raids, signups, placeholders, players, characters, instances, loading, error, reload } = useRaidWeek(landing)
  const classNames = useClasses().map((c) => c.name)

  const raid = raids.find((r) => r.id === params.get('raid')) ?? defaultRaid(raids, now)
  usePageTitle(raid?.title)
  // Selection and messages belong to one raid and clear when another is shown.
  const [selection, setSelection] = useState<{ raid: string; key: string | null }>({ raid: '', key: null })
  const [note, setNote] = useState<{ raid: string; text: string | null }>({ raid: '', text: null })
  const selected = selection.raid === raid?.id ? selection.key : null
  const message = note.raid === raid?.id ? note.text : null
  const setSelected = (key: string | null) => setSelection({ raid: raid?.id ?? '', key })
  const setMessage = (text: string | null) => setNote({ raid: raid?.id ?? '', text })
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<Raid | 'new' | null>(null)
  const [owned, setOwned] = useState<{ owner: string; list: Character[] }>({ owner: '', list: [] })
  const [pickedCharacter, setPickedCharacter] = useState('')
  // While the walkthrough plays, the player's own signup makes way for a practice one that is never saved.
  const [practice, setPractice] = useState<Practice | null>(null)
  // The practice as the page last showed it, for the walkthrough to step back to.
  const practiceNow = useRef<Practice | null>(null)
  useEffect(() => {
    practiceNow.current = practice
  }, [practice])
  const me = session?.user.id
  const leads = canManageTeams(player?.role)
  const officer = canManageRaids(player?.role)

  useEffect(() => {
    if (!me) return
    void supabase
      .from('characters')
      .select('*')
      .eq('owner_id', me)
      .then(({ data }) => setOwned({ owner: me, list: sortCharacters((data ?? []) as Character[]) }))
  }, [me])
  const myCharacters = owned.owner === me ? owned.list : []
  const signingUp = Boolean(
    raid && session && myCharacters.length > 0 && countdown(new Date(raid.starts_at), now).state !== 'over',
  )

  const startPractice = useCallback(() => {
    setSelection({ raid: '', key: null })
    setPractice({ signup: null })
  }, [])

  // The walkthrough plays by itself the first time someone who can sign up opens the page on this device.
  useEffect(() => {
    if (loading || !me || !signingUp || seenWalkthrough('signup', me)) return
    let timer = 0
    const begin = () => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', begin)
      // A table still being laid down settles first.
      const settle = document.querySelector('.table-stage.opening') ? 2800 : 900
      timer = window.setTimeout(() => {
        markWalkthroughSeen('signup', me)
        startPractice()
      }, settle)
    }
    document.addEventListener('visibilitychange', begin)
    begin()
    return () => {
      document.removeEventListener('visibilitychange', begin)
      window.clearTimeout(timer)
    }
  }, [loading, me, signingUp, startPractice])

  const savedSignups = signups.filter((s) => s.raid_id === raid?.id)
  const raidSignups = practice && me ? withPractice(savedSignups, me, practice.signup) : savedSignups
  const team = raidSignups.filter((s) => s.placement === 'team')
  const reserves = reserveList(raidSignups)
  // The reserves as listed, with those who can't make it in their place.
  const roll = reserveRoll(raidSignups)
  // Placeholders hold places in the team until a real player takes them.
  const held = placeholders.filter((p) => p.raid_id === raid?.id)
  const lineUp = [...team, ...raidPlaceholderEntries(held, characters)]
  const heldKeys = new Set(held.map((p) => p.id))
  const summary = raid ? teamSummary(raid.size, lineUp, Boolean(raid.leader_id), raidComposition(raid)) : null
  const mainTank = mainTankOf(raid?.main_tank_id, team)
  // With nothing booked, the table still shows the places of a 10 player team.
  const table = formation(lineUp, summary?.open ?? composition(10), rowWidth(raid?.size ?? 10, narrow), mainTank)
  const chosen = table.pins.find((p) => pinKey(p) === selected)
  // Anyone off the team can be picked from the reserves list.
  const chosenReserve = chosen ? undefined : roll.find((s) => s.id === selected)
  const mine = raidSignups.find((s) => s.player_id === me)
  // The leading character's name. The person's name is only for raids saved before leaders were characters.
  const leaderName =
    characters.find((c) => c.id === raid?.leader_character_id)?.name ??
    players.find((p) => p.id === raid?.leader_id)?.display_name

  async function run(work: () => PromiseLike<{ error: { code?: string; message: string } | null }>) {
    setBusy(true)
    const { error: failed } = await work()
    setMessage(failed ? describeSaveError(failed) : null)
    await reload()
    setBusy(false)
  }

  function go(next: { week?: string; raid?: string | null }) {
    const p = new URLSearchParams(params)
    if (next.week !== undefined) {
      p.set('week', next.week)
      p.delete('raid')
    }
    if (next.raid) p.set('raid', next.raid)
    setParams(p, { replace: true })
  }

  const answer = (value: SignupAnswer, characterId: string) =>
    run(() =>
      mine
        ? supabase.from('raid_signups').update({ answer: value }).eq('id', mine.id)
        : supabase.from('raid_signups').insert({ raid_id: raid!.id, character_id: characterId, player_id: me, answer: value }),
    )
  const place = (s: SignupWithCharacter, placement: SignupPlacement) =>
    run(() => supabase.rpc('place_signup', { signup_id: s.id, new_placement: placement }))
  // The role someone plays in this raid. Their character's own role clears it.
  const roleCall = (s: SignupWithCharacter, role: RaidRole) =>
    supabase.rpc('set_signup_role', { signup_id: s.id, new_role: role === s.character.role ? null : role })
  const setRole = (s: SignupWithCharacter, role: RaidRole) => run(() => roleCall(s, role))
  const placeAs = (s: SignupWithCharacter, role: RaidRole) =>
    run(async () => {
      const switched = await roleCall(s, role)
      return switched.error ? switched : supabase.rpc('place_signup', { signup_id: s.id, new_placement: 'team' })
    })
  const addHeld = (className: string, role: RaidRole) =>
    run(() => supabase.from('raid_placeholders').insert({ raid_id: raid!.id, class: className, role }))
  const setHeldRole = (id: string, role: RaidRole) =>
    run(() => supabase.from('raid_placeholders').update({ role }).eq('id', id))
  const setHeldName = (id: string, name: string | null) =>
    run(() => supabase.from('raid_placeholders').update({ name }).eq('id', id))
  const swapIn = (id: string, s: SignupWithCharacter) =>
    run(() => supabase.rpc('fill_placeholder', { placeholder: id, signup_id: s.id }))
  const removeHeld = (id: string) => run(() => supabase.from('raid_placeholders').delete().eq('id', id))
  const setMainTank = (s: SignupWithCharacter, main: boolean) =>
    main || s.id === mainTank
      ? run(() => supabase.rpc('set_main_tank', { raid: raid!.id, signup_id: main ? s.id : null }))
      : Promise.resolve()
  const setMix = (mix: { tanks: number; healers: number } | null) =>
    run(() =>
      supabase.rpc('set_raid_roles', { raid: raid!.id, new_tanks: mix?.tanks ?? null, new_healers: mix?.healers ?? null }),
    )
  const setAnswer = (s: SignupWithCharacter, value: SignupAnswer) =>
    run(() => supabase.from('raid_signups').update({ answer: value }).eq('id', s.id))
  const move = (index: number, by: number) => {
    const ids = roll.map((s) => s.id)
    const [item] = ids.splice(index, 1)
    ids.splice(index + by, 0, item)
    return run(() => supabase.rpc('set_reserve_order', { raid: raid!.id, ordered: ids }))
  }

  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i))

  /** The walkthrough: a white hand signs up for this raid for practice, then shows what each answer does. */
  function scenes(): Scene[] {
    const verb = pressWord()
    const character = myCharacters.find((c) => c.id === pickedCharacter) ?? myCharacters[0]
    const change = (next: Partial<SignupWithCharacter>) =>
      setPractice((p) => (p?.signup ? { signup: { ...p.signup, ...next } } : p))
    const say = (value: SignupAnswer) => (t: Tour) =>
      t.click(find(`.signup-answers [data-value="${value}"]`), () =>
        // Saying no to a raid takes a place in the team back to the reserves, as it does for real.
        change(value === 'absent' ? { answer: value, placement: 'reserve' } : { answer: value }),
      )
    // Points along the practice line in the reserves, keeping clear of the name. When the
    // reserves are down past the map, as on phones, the line under the raid says it instead.
    const toReserves = async (t: Tour, part: '.roll-pos' | '.roll-status') => {
      await t.wait(600)
      const roll = find('.roll-panel').getBoundingClientRect()
      const card = find('.raid-card').getBoundingClientRect()
      if (roll.top < card.bottom) await t.move(find(`.reserve-line[data-key="${PRACTICE_ID}"] ${part}`))
      else await t.move(find('.signup-who > :first-child'), 1100, [0.35, 0.75])
    }

    const list: Scene[] = [
      {
        line: "Here's how to sign up for a raid. It's only practice, so nothing gets saved.",
        act: (t) => t.appear(find('.raid-card .raid-title')),
      },
      {
        line: `Each raid this week has a diamond below. ${verb} one to open that raid.`,
        act: (t) => t.move(find('.route-day.current .peg')),
      },
    ]
    if (myCharacters.length > 1) {
      list.push({
        line: 'Pick the character you want to bring.',
        act: (t) => t.move(find('.signup select')),
      })
    }
    list.push({
      line: 'Sign up for each raid you want to come to. You start in the reserves.',
      act: async (t) => {
        await t.click(find('.signup-button'), () =>
          setPractice({ signup: practiceSignup(raid!.id, me!, character, new Date()) }),
        )
        await toReserves(t, '.roll-pos')
      },
    })
    list.push(
      {
        // Shown even with a full team, where the practice signup stands in as one more.
        line: 'When a leader picks the team, they move you onto the map.',
        act: async (t) => {
          change({ placement: 'team' })
          await t.wait(700)
          await t.move(find(`.table-spot[data-key="${PRACTICE_ID}"] .pin`))
        },
      },
      {
        line: 'Not sure yet? Say Maybe. You can change your answer any time.',
        act: say('maybe'),
      },
      {
        line: "Can't make it takes you off the map, and you keep your place in the reserves.",
        act: async (t) => {
          await say('absent')(t)
          await toReserves(t, '.roll-status')
        },
      },
      {
        line: 'Switch back to Coming and that place is still yours.',
        act: say('coming'),
      },
      {
        line: `${verb} ? any time to watch this again.`,
        act: (t) => t.move(find('.raid-card .help-button')),
      },
    )
    return list
  }

  return (
    <div className="raids" inert={practice !== null}>
      {practice && (
        <Walkthrough
          scenes={scenes()}
          onEnd={() => setPractice(null)}
          snapshot={() => practiceNow.current ?? { signup: null }}
          restore={setPractice}
        />
      )}
      <section className={`loch-hero${raid ? ' with-roll' : ''}`} aria-label={raid ? `${raid.title} line-up` : 'Line-up'}>
        <SandTable
          board={raid?.id ?? 'empty'}
          formation={table}
          selected={selected}
          onSelect={(key) => setSelected(selected === key ? null : key)}
          leaderId={raid?.leader_id ?? null}
          mainTank={mainTank}
          preview={!raid}
          placeholders={heldKeys}
          waiting={loading && raids.length === 0}
          scene={sceneFor(raid?.size)}
        />

        <section className="raid-card" aria-live="polite">
          <WaxSeal />
          <div className="raid-card-body">
            {raid && summary ? (
              <>
                <div className="raid-head">
                  <h1 className="raid-title">
                    {raid.title}
                    <span className="instance">{raid.instance}</span>
                  </h1>
                  {signingUp && (
                    <button
                      type="button"
                      className="help-button"
                      aria-label="Show me how to sign up"
                      title="Show me how to sign up"
                      disabled={loading}
                      onClick={startPractice}
                    >
                      <span aria-hidden="true">?</span>
                    </button>
                  )}
                </div>
                <p className="raid-when">
                  {formatRaidTime(new Date(raid.starts_at))}
                  <span className="meta">
                    Your local time, {zoneLabel(new Date(raid.starts_at))}
                    {leaderName ? `, led by ${leaderName}` : ''}
                  </span>
                </p>
                <div>
                  <span className="raid-count">
                    {team.length} of {summary.size}
                  </span>
                  {held.length > 0 && (
                    <span className="meta">
                      {held.length} {held.length === 1 ? 'placeholder' : 'placeholders'}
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
                {leads && (
                  <RoleMix
                    want={summary.want}
                    custom={raid.tanks != null}
                    busy={busy}
                    onChange={(mix) => void setMix(mix)}
                  />
                )}
                <Countdown startsAt={new Date(raid.starts_at)} now={now} />
                {countdown(new Date(raid.starts_at), now).state !== 'over' && (
                  <SignupBox
                    signedIn={Boolean(session)}
                    onSignIn={() => void signIn()}
                    characters={myCharacters}
                    mine={mine}
                    reservePosition={mine ? reserves.findIndex((s) => s.id === mine.id) + 1 : 0}
                    busy={busy}
                    selectedCharacter={pickedCharacter || myCharacters[0]?.id || ''}
                    onSelectCharacter={setPickedCharacter}
                    onAnswer={(value, characterId) => void answer(value, characterId)}
                    onCharacter={(characterId) =>
                      void run(() => supabase.from('raid_signups').update({ character_id: characterId }).eq('id', mine!.id))
                    }
                    onWithdraw={() => void run(() => supabase.from('raid_signups').delete().eq('id', mine!.id))}
                  />
                )}
              </>
            ) : (
              <>
                <h1 className="raid-title">Raids</h1>
                <p className="raid-when">{loading ? '' : 'Nothing booked this week.'}</p>
              </>
            )}
          </div>
        </section>

        {raid && (
          <aside className="roll-panel" aria-label="Who is coming">
            {chosen || chosenReserve ? (
              <>
                <button type="button" className="link-button roll-back" onClick={() => setSelected(null)}>
                  <Icon path={ARROW_LEFT} size={13} />
                  Everyone
                </button>
                <section className="focus-card" aria-label="Selected">
                {chosenReserve ? (
                  <SignupCard
                    key={chosenReserve.id}
                    signup={chosenReserve}
                    role={playedRole(chosenReserve)}
                    reservePlace={reserves.findIndex((s) => s.id === chosenReserve.id) + 1}
                    playerName={players.find((p) => p.id === chosenReserve.player_id)?.display_name ?? ''}
                    leader={chosenReserve.player_id === raid.leader_id}
                    leads={leads}
                    busy={busy}
                    full={(summary?.placed ?? 0) >= raid.size}
                    onRole={(r) => void setRole(chosenReserve, r)}
                    onAnswer={(a) => void setAnswer(chosenReserve, a)}
                    onPlace={() => void place(chosenReserve, 'team')}
                  />
                ) : chosen?.kind === 'player' && isPlaceholder(chosen.signup) ? (
                  <HeldPlace
                    key={chosen.signup.id}
                    entry={chosen.signup}
                    held={held.find((p) => p.id === chosen.signup.id)}
                    role={chosen.role}
                    swaps={swapCandidates({ class: chosen.signup.character.class, role: chosen.role }, reserves)}
                    canEdit={leads}
                    busy={busy}
                    onRole={(r) => void setHeldRole(chosen.signup.id, r)}
                    onName={(name) => void setHeldName(chosen.signup.id, name)}
                    onSwap={(s) => void swapIn(chosen.signup.id, s).then(() => setSelected(null))}
                    onRemove={() => void removeHeld(chosen.signup.id).then(() => setSelected(null))}
                  />
                ) : chosen?.kind === 'player' ? (
                  <SignupCard
                    key={chosen.signup.id}
                    signup={chosen.signup}
                    role={chosen.role}
                    playerName={players.find((p) => p.id === chosen.signup.player_id)?.display_name ?? ''}
                    leader={chosen.signup.player_id === raid.leader_id}
                    leads={leads}
                    busy={busy}
                    full={false}
                    duty={tankDuty({ ...chosen.signup, role: chosen.role }, mainTank)}
                    onRole={(r) => chosen.role !== r && void setRole(chosen.signup, r)}
                    onDuty={(main) => void setMainTank(chosen.signup, main)}
                    onAnswer={(a) => void setAnswer(chosen.signup, a)}
                    onReserve={() => void place(chosen.signup, 'reserve').then(() => setSelected(null))}
                  />
                ) : chosen ? (
                  <OpenPlace
                    role={chosen.role}
                    next={firstReserveFor(chosen.role, reserves)}
                    could={firstReserveWhoCould(chosen.role, reserves)}
                    canPlace={leads}
                    busy={busy}
                    onPlace={(s) => void place(s, 'team').then(() => setSelected(null))}
                    onPlaceAs={(s) => void placeAs(s, chosen.role).then(() => setSelected(null))}
                    classes={classesFor(chosen.role, classNames)}
                    onHold={(name) => void addHeld(name, chosen.role).then(() => setSelected(null))}
                  />
                ) : null}
              </section>
              </>
            ) : (
              <MusterRoll
                size={raid.size}
                team={lineUp}
                reserves={roll}
                leaderCharacterId={raid.leader_character_id}
                mainTank={mainTank}
                selected={selected}
                onSelect={(key) => setSelected(selected === key ? null : key)}
                leads={leads}
                busy={busy}
                full={(summary?.placed ?? 0) >= raid.size}
                onMove={(i, by) => void move(i, by)}
                onAdd={(s) => void place(s, 'team')}
              />
            )}
          </aside>
        )}
      </section>

      <nav className="route" aria-label="Raid week">
        <div className="route-inner">
          <div className="route-head">
            <button
              type="button"
              className="icon-button bare"
              aria-label="Previous week"
              onClick={() => go({ week: dayKey(addDays(week, -7)) })}
            >
              <Icon path={ARROW_LEFT} size={16} />
            </button>
            <h2>{formatWeek(week)}</h2>
            <button
              type="button"
              className="icon-button bare"
              aria-label="Next week"
              onClick={() => go({ week: dayKey(addDays(week, 7)) })}
            >
              <Icon path={ARROW_RIGHT} size={16} />
            </button>
          </div>
          <ol className="route-days">
            {days.map((day) => {
              const onDay = raids
                .filter((r) => sameDay(localParts(new Date(r.starts_at)), day))
                .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
              // The day's diamond picks its first raid, then each press moves to the next.
              const at = onDay.findIndex((r) => r.id === raid?.id)
              const next = onDay[(at + 1) % onDay.length]
              const classes = [
                'route-day',
                sameDay(day, today) ? 'today' : '',
                onDay.length ? 'has-raid' : '',
                onDay.some((r) => r.id === raid?.id) ? 'current' : '',
              ]
              return (
                <li key={dayKey(day)} className={classes.filter(Boolean).join(' ')}>
                  <span className="dow">{weekdayName(day).slice(0, 3).toUpperCase()}</span>
                  {next ? (
                    <button
                      type="button"
                      className="peg"
                      aria-label={`${weekdayName(day)} ${day.d}, ${next.title}`}
                      onClick={() => next.id !== raid?.id && go({ raid: next.id })}
                    >
                      <span>{day.d}</span>
                    </button>
                  ) : (
                    <span className="peg">
                      <span>{day.d}</span>
                    </span>
                  )}
                  <span className="week-raids">
                    {onDay.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        className="week-raid"
                        aria-current={r.id === raid?.id}
                        onClick={() => go({ raid: r.id })}
                      >
                        <span className="week-raid-title">{r.title}</span>
                        <span className="week-raid-time">
                          <span className="week-raid-comma">, </span>
                          {formatShortTime(new Date(r.starts_at))}
                        </span>
                      </button>
                    ))}
                  </span>
                </li>
              )
            })}
          </ol>
          <div className="route-tools">
            {!sameDay(week, weekStart(today)) && (
              <button type="button" className="link-button" onClick={() => go({ week: dayKey(weekStart(today)) })}>
                This week
              </button>
            )}
            {officer && (
              <>
                {raid && (
                  <button type="button" className="button quiet" onClick={() => setEditing(raid)}>
                    Edit raid
                  </button>
                )}
                <button type="button" className="button" onClick={() => setEditing('new')}>
                  New raid
                </button>
              </>
            )}
          </div>
        </div>
      </nav>

      <div className="loch-below">
        {(message || error) && (
          <p className="error" role="status" style={{ marginTop: 12 }}>
            {message ?? error}
          </p>
        )}

      </div>

      {editing && (
        <RaidEditor
          raid={editing === 'new' ? null : editing}
          instances={instances}
          characters={characters}
          players={players}
          defaultDay={raid ? localParts(new Date(raid.starts_at)) : today}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setEditing(null)
            // Show the raid's week, or stay on this one after a cancel.
            const target = saved ? weekStart(saved.day) : week
            const p = new URLSearchParams(params)
            p.set('week', dayKey(target))
            if (saved) p.set('raid', saved.id)
            else p.delete('raid')
            setParams(p, { replace: true })
            // A new week loads by itself; the same week needs a reload.
            if (sameDay(target, week)) void reload()
          }}
        />
      )}
    </div>
  )
}

function Countdown({ startsAt, now }: { startsAt: Date; now: Date }) {
  const c = countdown(startsAt, now)
  if (c.state !== 'upcoming') {
    return (
      <div className="countdown">
        <span className="countdown-state">{c.state === 'live' ? 'Under way' : 'Done'}</span>
      </div>
    )
  }
  const parts: [number, string, string][] = [
    [c.days, c.days === 1 ? 'DAY' : 'DAYS', 'day'],
    [c.hours, c.hours === 1 ? 'HR' : 'HRS', 'hour'],
    [c.minutes, 'MIN', 'minute'],
  ]
  const spoken = listed(parts.filter(([value]) => value > 0).map(([value, , name]) => count(value, name)))
  return (
    <div className="countdown" role="timer" aria-label={`Starts in ${spoken}`}>
      {parts.map(([value, unit, name]) => (
        <span key={name} className="countdown-part" aria-hidden="true">
          <span className="countdown-value">{String(value).padStart(2, '0')}</span>
          <span className="countdown-unit">{unit}</span>
        </span>
      ))}
    </div>
  )
}

function OpenPlace({
  role,
  next,
  could,
  canPlace,
  busy,
  onPlace,
  onPlaceAs,
  classes,
  onHold,
}: {
  role: RaidRole
  next: SignupWithCharacter | undefined
  /** A reserve whose class could switch to the role, when nobody plays it. */
  could: SignupWithCharacter | undefined
  canPlace: boolean
  busy: boolean
  onPlace: (s: SignupWithCharacter) => void
  onPlaceAs: (s: SignupWithCharacter) => void
  /** Classes that can play the role, for holding the place with a placeholder. */
  classes: string[]
  onHold: (className: string) => void
}) {
  return (
    <>
      <div className="focus-who">
        <Token size="medium" />
        <div>
          <div className="display">Open place</div>
          <div className="meta">{ROLE_WORDS[role].noun} wanted</div>
        </div>
      </div>
      {next ? (
        <p data-class={classKey(next.character.class)}>
          First in line: <strong className="class-colour">{next.character.name}</strong>
          {next.answer === 'maybe' ? ' (maybe)' : ''}
        </p>
      ) : (
        <p className="hint">No reserve plays this role.</p>
      )}
      {canPlace && next && (
        <button
          type="button"
          className="button quiet small"
          style={{ alignSelf: 'flex-start' }}
          disabled={busy}
          onClick={() => onPlace(next)}
        >
          Add {next.character.name}
        </button>
      )}
      {canPlace && !next && could && (
        <button
          type="button"
          className="button quiet small"
          style={{ alignSelf: 'flex-start' }}
          disabled={busy}
          onClick={() => onPlaceAs(could)}
        >
          Add {could.character.name} as {ROLE_WORDS[role].noun}
        </button>
      )}
      {canPlace && (
        <div>
          <div className="meta">Hold for</div>
          <ClassPicker
            classes={classes}
            busy={busy}
            label={(name) => `Hold for a ${name} ${ROLE_WORDS[role].noun}`}
            onPick={onHold}
          />
        </div>
      )}
    </>
  )
}

/** A place held for a class, or for someone pencilled in who hasn't signed up. */
function HeldPlace({
  entry,
  held,
  role,
  swaps,
  canEdit,
  busy,
  onRole,
  onName,
  onSwap,
  onRemove,
}: {
  entry: SignupWithCharacter
  held: RaidPlaceholder | undefined
  role: RaidRole
  /** Reserves who could take the place. */
  swaps: SignupWithCharacter[]
  canEdit: boolean
  busy: boolean
  onRole: (role: RaidRole) => void
  onName: (name: string | null) => void
  onSwap: (s: SignupWithCharacter) => void
  onRemove: () => void
}) {
  const c = entry.character
  const pencilled = Boolean(held?.character_id)
  const saved = held?.name ?? ''
  const roles = classRoles(c.class)
  return (
    <>
      <div className="focus-who" data-class={classKey(c.class)}>
        <Token className={c.class} size="medium" ghost />
        <div>
          <div className="display">{pencilled || saved ? c.name : 'Placeholder'}</div>
          <div className="meta">
            {c.class}
            {pencilled || saved ? ', not signed up' : ''}
          </div>
        </div>
      </div>
      {canEdit && !pencilled && <PlaceholderName saved={saved} onSave={onName} />}
      <dl className="facts">
        <dt>Role</dt>
        <dd>
          {canEdit ? (
            <RoleSwitch label="Role in this raid" roles={roles} role={role} busy={busy} onRole={onRole} />
          ) : (
            ROLE_WORDS[role].label
          )}
        </dd>
      </dl>
      {canEdit &&
        (swaps.length > 0 ? (
          <ul className="plain swap-list">
            {swaps.slice(0, 5).map((s) => (
              <li key={s.id} data-class={classKey(s.character.class)}>
                <button type="button" className="button quiet small" disabled={busy} onClick={() => onSwap(s)}>
                  Swap in <span className="class-colour">{s.character.name}</span>
                  {s.answer === 'maybe' ? ' (maybe)' : ''}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">No reserve can take this yet.</p>
        ))}
      {canEdit && (
        <button type="button" className="button quiet small" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={onRemove}>
          Take out
        </button>
      )}
    </>
  )
}
