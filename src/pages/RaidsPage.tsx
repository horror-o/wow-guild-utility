import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { Countdown } from '../components/Countdown'
import { ARROW_LEFT, Icon } from '../components/Icons'
import { MusterRoll } from '../components/MusterRoll'
import { NoteBox } from '../components/NoteBox'
import { HeldPlace, OpenPlace, SignupCard } from '../components/RaidPlaces'
import { RaidEditor } from '../components/RaidEditor'
import { RoleMix } from '../components/RoleMix'
import { SandTable } from '../components/SandTable'
import { SignupBox } from '../components/SignupBox'
import { TeamCount } from '../components/TeamCount'
import { Walkthrough } from '../components/Walkthrough'
import { WaxSeal } from '../components/WaxSeal'
import { WeekRoute } from '../components/WeekRoute'
import { describeSaveError, sortCharacters } from '../lib/characters'
import { useMediaQuery, useNow, usePageTitle } from '../lib/hooks'
import { isPlaceholder, raidPlaceholderEntries, swapCandidates } from '../lib/placeholders'
import { classesFor } from '../lib/plans'
import { canManageRaids, canManageTeams } from '../lib/permissions'
import { recountPings } from '../lib/playerPings'
import {
  composition,
  firstReserveFor,
  firstReserveWhoCould,
  formation,
  mainTankOf,
  pinKey,
  playedRole,
  raidComposition,
  raidName,
  reserveList,
  reserveRoll,
  rowWidth,
  sceneFor,
  tankDuty,
  teamName,
  teamSummary,
} from '../lib/raids'
import { signupScenes, type Practice } from '../lib/signupTour'
import { supabase } from '../lib/supabase'
import {
  RAID_LENGTH_MS,
  countdown,
  dayKey,
  formatRaidTime,
  landingWeek,
  localParts,
  localToday,
  parseDayKey,
  sameDay,
  weekStart,
  zoneLabel,
} from '../lib/time'
import type { Character, Raid, RaidRole, SignupAnswer, SignupPlacement, SignupWithCharacter } from '../lib/types'
import { useLeaderNotes } from '../lib/useLeaderNotes'
import { useNextRaidStart } from '../lib/useNextRaid'
import { useClasses } from '../lib/useClasses'
import { useRaidWeek } from '../lib/useRaidWeek'
import { markWalkthroughSeen, seenWalkthrough, withPractice } from '../lib/walkthrough'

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
  const [practice, setPractice] = useState<Practice>(null)
  // The practice as the page last showed it, for the walkthrough to step back to.
  const practiceNow = useRef<Practice>(null)
  useEffect(() => {
    practiceNow.current = practice
  }, [practice])
  const me = session?.user.id
  const leads = canManageTeams(player?.role)
  const officer = canManageRaids(player?.role)
  const { notes: raidNotes, save: saveRaidNote } = useLeaderNotes('raid_notes', raids, leads)
  const { notes: signupNotes, save: saveSignupNote } = useLeaderNotes('raid_signup_notes', signups, leads)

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
  const chosenSignup =
    chosenReserve ?? (chosen?.kind === 'player' && !isPlaceholder(chosen.signup) ? chosen.signup : undefined)
  const mine = raidSignups.find((s) => s.player_id === me)
  // The leading character's name. The person's name is only for raids saved before leaders were characters.
  const leaderName =
    characters.find((c) => c.id === raid?.leader_character_id)?.name ??
    players.find((p) => p.id === raid?.leader_id)?.display_name
  const teamTitle = raid ? teamName(raid) : ''
  const subtitle = leaderName ? `${teamTitle ? `${teamTitle}, led` : 'Led'} by ${leaderName}` : teamTitle

  async function run(work: () => PromiseLike<{ error: { code?: string; message: string } | null }>) {
    setBusy(true)
    const { error: failed } = await work()
    setMessage(failed ? describeSaveError(failed) : null)
    await reload()
    // Signing up or changing your answer marks that raid's pings as seen.
    recountPings()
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
  const keepNote = async (raidId: string, saving: ReturnType<typeof saveRaidNote>) => {
    const { error: failed } = await saving
    setNote({ raid: raidId, text: failed ? describeSaveError(failed) : null })
  }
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

  return (
    <div className="raids" inert={practice !== null}>
      {practice && (
        <Walkthrough
          scenes={signupScenes({
            raidId: raid!.id,
            playerId: me!,
            characters: myCharacters,
            picked: myCharacters.find((c) => c.id === pickedCharacter) ?? myCharacters[0],
            setPractice,
          })}
          onEnd={() => setPractice(null)}
          snapshot={() => practiceNow.current ?? { signup: null }}
          restore={setPractice}
        />
      )}
      <section className={`loch-hero${raid ? ' with-roll' : ''}`} aria-label={raid ? `${raidName(raid)} line-up` : 'Line-up'}>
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
                  <h1 className="raid-title">{raid.instance}</h1>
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
                  {subtitle && <p className="subtitle">{subtitle}</p>}
                </div>
                <p className="raid-when">
                  {formatRaidTime(new Date(raid.starts_at))}
                  <span className="meta">Your local time, {zoneLabel(new Date(raid.starts_at))}</span>
                </p>
                {leads ? (
                  // The two sit side by side, so their keys must differ even when both are empty.
                  <div className="note-lines">
                    <NoteBox
                      key={`everyone:${raid.id}:${raid.notes}`}
                      label="Notes for everyone"
                      note={raid.notes}
                      maxLength={500}
                      onSave={(text) => void run(() => supabase.rpc('set_raid_notes', { raid: raid.id, new_notes: text }))}
                    />
                    {raidNotes && (
                      <NoteBox
                        key={`leaders:${raid.id}:${raidNotes[raid.id] ?? ''}`}
                        label="Leader notes"
                        prefix="Leaders: "
                        note={raidNotes[raid.id] ?? ''}
                        maxLength={200}
                        onSave={(text) => void keepNote(raid.id, saveRaidNote(raid.id, text))}
                      />
                    )}
                  </div>
                ) : (
                  raid.notes && <p className="raid-notes">{raid.notes}</p>
                )}
                <TeamCount placed={team.length} size={summary.size} placeholders={held.length} issues={summary.issues} />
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
                {chosenSignup && signupNotes && (
                  <NoteBox
                    key={`${chosenSignup.id}:${signupNotes[chosenSignup.id] ?? ''}`}
                    label="Leader notes"
                    prefix="Leaders: "
                    note={signupNotes[chosenSignup.id] ?? ''}
                    maxLength={200}
                    onSave={(text) => void keepNote(raid.id, saveSignupNote(chosenSignup.id, text))}
                  />
                )}
              </section>
              </>
            ) : (
              <MusterRoll
                size={raid.size}
                team={lineUp}
                reserves={roll}
                leaderCharacterId={raid.leader_character_id}
                mainTank={mainTank}
                notes={signupNotes}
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

      <WeekRoute
        week={week}
        today={today}
        raids={raids}
        current={raid}
        notes={raidNotes}
        onWeek={(w) => go({ week: dayKey(w) })}
        onRaid={(id) => go({ raid: id })}
      >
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
      </WeekRoute>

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
          note={editing === 'new' ? '' : (raidNotes?.[editing.id] ?? '')}
          instances={instances}
          characters={characters}
          players={players}
          defaultDay={raid ? localParts(new Date(raid.starts_at)) : today}
          onClose={() => setEditing(null)}
          onSaved={async (saved) => {
            setEditing(null)
            if (saved && saved.note !== (raidNotes?.[saved.id] ?? '')) {
              await keepNote(saved.id, saveRaidNote(saved.id, saved.note))
            }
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
