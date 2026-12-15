import { ROLE_WORDS, classRoles } from '../lib/characters'
import { classKey } from '../lib/icons'
import { switchRoles } from '../lib/raids'
import type { Character, RaidRole, SignupWithCharacter } from '../lib/types'
import { ClassPicker } from './ClassPicker'
import { RoleIcon } from './Icons'
import { PlaceholderName } from './PlaceholderName'
import { RoleSwitch } from './RoleSwitch'
import { Token } from './Token'

/** A place on the plan taken by a character or a placeholder. */
export function PlanSlot({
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
          <RoleSwitch label="Role in this plan" roles={roles} role={role} busy={busy} onRole={onRole} />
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

/** An open place on the plan, with who could take it. */
export function OpenSlot({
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
          <div className="meta">{ROLE_WORDS[role].noun} wanted</div>
        </div>
      </div>
      {found.plays.length === 0 && found.could.length === 0 ? (
        <p className="hint">Nobody left who can play this.</p>
      ) : (
        <Bench list={[...found.plays, ...found.could]} switchTo={role} playerName={playerName} busy={busy} onAdd={onAdd} />
      )}
      <ClassPicker classes={classes} busy={busy} label={(name) => `Add a placeholder ${name} ${ROLE_WORDS[role].noun}`} onPick={onPlaceholder} />
    </>
  )
}

/** Characters not in the plan yet, with an Add button each. */
export function Bench({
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
                <RoleIcon role={role} size={13} /> <span className="visually-hidden">{ROLE_WORDS[role].label}</span>
                {playerName(c.owner_id)}
              </span>
              {role !== c.role && <em> as {ROLE_WORDS[role].noun}</em>}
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
