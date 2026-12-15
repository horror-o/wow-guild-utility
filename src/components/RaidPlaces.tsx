import { ROLE_WORDS, classRoles } from '../lib/characters'
import { classKey } from '../lib/icons'
import { ANSWERS, ANSWER_LABEL, switchRoles, type TankDuty } from '../lib/raids'
import type { RaidPlaceholder, RaidRole, SignupAnswer, SignupWithCharacter } from '../lib/types'
import { ClassPicker } from './ClassPicker'
import { PlaceholderName } from './PlaceholderName'
import { RoleSwitch } from './RoleSwitch'
import { Segmented } from './Segmented'
import { Token } from './Token'

const DUTY_LABEL = { main: 'Main tank', off: 'Off tank' } as const

/** Someone signed up, on the map or in the reserves. Leaders can change their role and say if they are coming. */
export function SignupCard({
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

/** An open place on the raid, with the first reserve who could take it. */
export function OpenPlace({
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
export function HeldPlace({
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
