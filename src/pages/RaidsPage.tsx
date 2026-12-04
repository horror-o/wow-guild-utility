import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { ARROW_DOWN, ARROW_LEFT, ARROW_RIGHT, ARROW_UP, Icon, RoleIcon } from '../components/Icons'
import { RaidEditor } from '../components/RaidEditor'
import { SandTable } from '../components/SandTable'
import { SignupBox } from '../components/SignupBox'
import { Token } from '../components/Token'
import { describeSaveError, sortCharacters } from '../lib/characters'
import { useMediaQuery, useNow } from '../lib/hooks'
import { classKey } from '../lib/icons'
import { canManageRaids, canManageTeams } from '../lib/permissions'
import {
  classRoles,
  composition,
  firstReserveFor,
  firstReserveWhoCould,
  formation,
  pinKey,
  playedRole,
  raidComposition,
  reserveList,
  stepComposition,
  teamSummary,
} from '../lib/raids'
import { supabase } from '../lib/supabase'
import {
  RAID_LENGTH_MS,
  addDays,
  countdown,
  dayKey,
  formatRaidTime,
  formatShortTime,
  formatWeek,
  localParts,
  localToday,
  landingWeek,
  parseDayKey,
  sameDay,
  weekStart,
  weekdayName,
  zoneName,
} from '../lib/time'
import type { Character, Raid, RaidRole, SignupAnswer, SignupPlacement, SignupWithCharacter } from '../lib/types'
import { useNextRaidStart } from '../lib/useNextRaid'
import { useRaidWeek } from '../lib/useRaidWeek'

const ROLE_LABEL = { tank: 'Tank', healer: 'Healer', damage: 'Damage' } as const
const ROLE_WANTED = { tank: 'tank', healer: 'healer', damage: 'damage dealer' } as const
const ROLE_PLURAL = { tank: 'tanks', healer: 'healers', damage: 'damage' } as const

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
  const { raids, signups, players, characters, instances, loading, error, reload } = useRaidWeek(landing)

  const raid = raids.find((r) => r.id === params.get('raid')) ?? defaultRaid(raids, now)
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

  const raidSignups = signups.filter((s) => s.raid_id === raid?.id)
  const team = raidSignups.filter((s) => s.placement === 'team')
  const reserves = reserveList(raidSignups)
  const absent = raidSignups.filter((s) => s.answer === 'absent')
  const summary = raid ? teamSummary(raid.size, team, Boolean(raid.leader_id), raidComposition(raid)) : null
  // With nothing booked, the table still shows the places of a 10 player team.
  const table = formation(team, summary?.open ?? composition(10), narrow ? 3 : 6)
  const chosen = table.pins.find((p) => pinKey(p) === selected)
  // Leaders can switch the selected player to any role their class can play.
  const roleChoices = leads && chosen?.kind === 'player' ? classRoles(chosen.signup.character.class) : []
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
  const setMix = (mix: { tanks: number; healers: number } | null) =>
    run(() =>
      supabase.rpc('set_raid_roles', { raid: raid!.id, new_tanks: mix?.tanks ?? null, new_healers: mix?.healers ?? null }),
    )
  const move = (index: number, by: number) => {
    const ids = reserves.map((s) => s.id)
    const [item] = ids.splice(index, 1)
    ids.splice(index + by, 0, item)
    return run(() => supabase.rpc('set_reserve_order', { raid: raid!.id, ordered: ids }))
  }

  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i))

  return (
    <div className="raids">
      <section className="loch-hero" aria-label={raid ? `${raid.title} line-up` : 'Line-up'}>
        <SandTable
          key={raid?.id ?? 'empty'}
          formation={table}
          selected={selected}
          onSelect={(key) => setSelected(selected === key ? null : key)}
          leaderId={raid?.leader_id ?? null}
          preview={!raid}
        />

        <section className="raid-card" aria-live="polite">
          <WaxSeal />
          {raid && summary ? (
            <>
              <h1 className="raid-title">
                {raid.title}
                <span className="instance">{raid.instance}</span>
              </h1>
              <p className="raid-when">
                {formatRaidTime(new Date(raid.starts_at))}
                <span className="meta">
                  {zoneName()} time
                  {leaderName ? `, led by ${leaderName}` : ''}
                </span>
              </p>
              <div>
                <span className="raid-count">
                  {summary.placed} of {summary.size}
                </span>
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
        </section>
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
              const onDay = raids.filter((r) => sameDay(localParts(new Date(r.starts_at)), day))
              const classes = [
                'route-day',
                sameDay(day, today) ? 'today' : '',
                onDay.length ? 'has-raid' : '',
                onDay.some((r) => r.id === raid?.id) ? 'current' : '',
              ]
              return (
                <li key={dayKey(day)} className={classes.filter(Boolean).join(' ')}>
                  <span className="dow">{weekdayName(day).slice(0, 3).toUpperCase()}</span>
                  <span className="peg">
                    <span>{day.d}</span>
                  </span>
                  <span className="week-raids">
                    {onDay.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        className="week-raid"
                        aria-current={r.id === raid?.id}
                        onClick={() => go({ raid: r.id })}
                      >
                        {r.title}, {formatShortTime(new Date(r.starts_at))}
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

        {raid && (
          <div className="table-notes">
            {chosen && (
              <section className="focus-card" aria-label="Selected">
                {chosen.kind === 'player' ? (
                  <>
                    <div className="focus-who" data-class={classKey(chosen.signup.character.class)}>
                      <Token className={chosen.signup.character.class} size="medium" />
                      <div>
                        <div className="display">{chosen.signup.character.name}</div>
                        <div className="meta">
                          {chosen.signup.character.spec ? `${chosen.signup.character.spec} ` : ''}
                          {chosen.signup.character.class}
                        </div>
                      </div>
                    </div>
                    <dl className="facts">
                      <dt>Role</dt>
                      <dd>
                        {roleChoices.length > 1 ? (
                          <div className="segmented small" role="group" aria-label="Role in this raid">
                            {roleChoices.map((r) => (
                              <button
                                key={r}
                                type="button"
                                aria-pressed={chosen.role === r}
                                disabled={busy}
                                onClick={() => chosen.role !== r && void setRole(chosen.signup, r)}
                              >
                                <RoleIcon role={r} size={14} />
                                {ROLE_LABEL[r]}
                              </button>
                            ))}
                          </div>
                        ) : (
                          ROLE_LABEL[chosen.role]
                        )}
                        {chosen.signup.player_id === raid.leader_id && (
                          roleChoices.length > 1 ? <span className="role-note">Raid leader</span> : ', raid leader'
                        )}
                      </dd>
                      <dt>Signup</dt>
                      <dd style={{ color: chosen.signup.answer === 'maybe' ? 'var(--maybe)' : 'var(--good)' }}>
                        {chosen.signup.answer === 'maybe' ? 'Maybe' : 'Coming'}
                      </dd>
                      <dt>Player</dt>
                      <dd>{players.find((p) => p.id === chosen.signup.player_id)?.display_name ?? ''}</dd>
                    </dl>
                    {leads && (
                      <button
                        type="button"
                        className="button quiet small"
                        style={{ alignSelf: 'flex-start' }}
                        disabled={busy}
                        onClick={() => void place(chosen.signup, 'reserve').then(() => setSelected(null))}
                      >
                        Move to reserves
                      </button>
                    )}
                  </>
                ) : (
                  <OpenPlace
                    role={chosen.role}
                    next={firstReserveFor(chosen.role, reserves)}
                    could={firstReserveWhoCould(chosen.role, reserves)}
                    canPlace={leads}
                    busy={busy}
                    onPlace={(s) => void place(s, 'team').then(() => setSelected(null))}
                    onPlaceAs={(s) => void placeAs(s, chosen.role).then(() => setSelected(null))}
                  />
                )}
              </section>
            )}

            <section aria-labelledby="reserves-title">
              <div id="reserves-title" className="section-label">
                Reserves
              </div>
              {reserves.length === 0 ? (
                <p className="hint">None yet.</p>
              ) : (
                <ol className="reserves">
                  {reserves.map((s, i) => (
                    <li key={s.id} className="reserve" data-class={classKey(s.character.class)}>
                      <span className="pos">{i + 1}</span>
                      <Token className={s.character.class} size="small" />
                      <span className="name">
                        <strong>{s.character.name}</strong>{' '}
                        <span className="meta">
                          <RoleIcon role={playedRole(s)} size={13} />{' '}
                          <span className="visually-hidden">{ROLE_LABEL[playedRole(s)]}</span>
                        </span>
                        {s.answer === 'maybe' && <em> maybe</em>}
                      </span>
                      {leads && (
                        <span className="reserve-tools">
                          <button
                            type="button"
                            className="icon-button bare"
                            aria-label={`Move ${s.character.name} up`}
                            disabled={busy || i === 0}
                            onClick={() => void move(i, -1)}
                          >
                            <Icon path={ARROW_UP} size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-button bare"
                            aria-label={`Move ${s.character.name} down`}
                            disabled={busy || i === reserves.length - 1}
                            onClick={() => void move(i, 1)}
                          >
                            <Icon path={ARROW_DOWN} size={14} />
                          </button>
                          <button
                            type="button"
                            className="button quiet small"
                            disabled={busy || (summary?.placed ?? 0) >= raid.size}
                            onClick={() => void place(s, 'team')}
                          >
                            Add
                          </button>
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              )}
              {absent.length > 0 && (
                <p className="hint" style={{ marginTop: 10 }}>
                  Can't make it: {absent.map((s) => s.character.name).join(', ')}
                </p>
              )}
            </section>
          </div>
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

/** The guild's tree pressed into red wax, holding the raid orders to the map. */
function WaxSeal() {
  return (
    <span className="wax-seal" aria-hidden="true">
      <svg width="18" height="21" viewBox="0 0 34 40">
        <path d="M17 31V20" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="17" cy="13" r="6" fill="currentColor" />
        <circle cx="11.5" cy="16" r="4" fill="currentColor" />
        <circle cx="22.5" cy="16" r="4" fill="currentColor" />
      </svg>
    </span>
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
    [c.days, c.days === 1 ? 'DAY' : 'DAYS', 'days'],
    [c.hours, c.hours === 1 ? 'HR' : 'HRS', 'hours'],
    [c.minutes, 'MIN', 'minutes'],
  ]
  return (
    <div
      className="countdown"
      role="timer"
      aria-label={`Starts in ${c.days} days, ${c.hours} hours and ${c.minutes} minutes`}
    >
      {parts.map(([value, unit, key]) => (
        <span key={key} className="countdown-part" aria-hidden="true">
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
}: {
  role: RaidRole
  next: SignupWithCharacter | undefined
  /** A reserve whose class could switch to the role, when nobody plays it. */
  could: SignupWithCharacter | undefined
  canPlace: boolean
  busy: boolean
  onPlace: (s: SignupWithCharacter) => void
  onPlaceAs: (s: SignupWithCharacter) => void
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
          Add {could.character.name} as {ROLE_WANTED[role]}
        </button>
      )}
    </>
  )
}

/** Tanks and healers wanted in this raid, for leaders. Damage fills the rest. */
function RoleMix({
  want,
  custom,
  busy,
  onChange,
}: {
  want: Record<RaidRole, number>
  custom: boolean
  busy: boolean
  onChange: (mix: { tanks: number; healers: number } | null) => void
}) {
  return (
    <div className="role-mix" role="group" aria-label="Roles wanted">
      {(['tank', 'healer'] as const).map((role) => {
        const fewer = stepComposition(want, role, -1)
        const more = stepComposition(want, role, 1)
        return (
          <span key={role} className="role-mix-part">
            <RoleIcon role={role} size={15} />
            <button
              type="button"
              className="step"
              aria-label={`Fewer ${ROLE_PLURAL[role]}`}
              disabled={busy || !fewer}
              onClick={() => fewer && onChange(fewer)}
            >
              −
            </button>
            <span className="n">
              {want[role]}
              <span className="visually-hidden"> {ROLE_PLURAL[role]}</span>
            </span>
            <button
              type="button"
              className="step"
              aria-label={`More ${ROLE_PLURAL[role]}`}
              disabled={busy || !more}
              onClick={() => more && onChange(more)}
            >
              +
            </button>
          </span>
        )
      })}
      <span className="role-mix-part">
        <RoleIcon role="damage" size={15} />
        <span className="n">
          {want.damage}
          <span className="visually-hidden"> damage</span>
        </span>
      </span>
      {custom && (
        <button type="button" className="link-button" disabled={busy} onClick={() => onChange(null)}>
          Reset
        </button>
      )}
    </div>
  )
}
