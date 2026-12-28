import { RAID_ROLES, ROLE_WORDS } from '../lib/characters'
import { classKey } from '../lib/icons'
import { isPlaceholder } from '../lib/placeholders'
import { playedRole, tankDuty } from '../lib/raids'
import type { SignupWithCharacter } from '../lib/types'
import { ARROW_DOWN, ARROW_UP, Crown, Icon, RoleIcon } from './Icons'
import { Token } from './Token'

interface Props {
  size: number
  /** The team, placeholders included. */
  team: SignupWithCharacter[]
  /** Everyone off the team in order. Those who can't make it keep their place but take no number. */
  reserves: SignupWithCharacter[]
  /** The leading character, to crown. */
  leaderCharacterId: string | null
  /** The main tank's signup, once a leader has picked one. */
  mainTank?: string | null
  /** Leaders' notes by signup id, for those who can see them. */
  notes: Record<string, string> | null
  selected: string | null
  onSelect: (key: string) => void
  /** Raid leaders and up order the reserves and bring them in. */
  leads: boolean
  busy: boolean
  full: boolean
  onMove: (index: number, by: number) => void
  onAdd: (signup: SignupWithCharacter) => void
}

/** Everyone in the raid at a glance: the team with who is coming, then the reserves in order. */
export function MusterRoll({ size, team, reserves, leaderCharacterId, mainTank = null, notes, selected, onSelect, leads, busy, full, onMove, onAdd }: Props) {
  // Reserves are numbered in order, skipping those who can't make it.
  const numbered = reserves.map((s, i) => ({
    s,
    out: s.answer === 'absent',
    place: reserves.slice(0, i + 1).filter((r) => r.answer !== 'absent').length,
  }))
  const sorted = [...team].sort(
    (a, b) =>
      RAID_ROLES.indexOf(playedRole(a)) - RAID_ROLES.indexOf(playedRole(b)) ||
      Number(isPlaceholder(a)) - Number(isPlaceholder(b)) ||
      a.character.name.localeCompare(b.character.name),
  )
  return (
    <div className="roll">
      <section aria-labelledby="roll-team">
        <h2 id="roll-team" className="roll-head">
          Team <span className="roll-count">{team.filter((s) => !isPlaceholder(s)).length} of {size}</span>
        </h2>
        {sorted.length === 0 ? (
          <p className="hint">Nobody yet.</p>
        ) : (
          <ul className="plain roll-list">
            {sorted.map((s) => {
              const held = isPlaceholder(s)
              const status = held ? 'held' : s.answer
              const duty = held ? null : tankDuty(s, mainTank)
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    className="roll-line"
                    data-class={classKey(s.character.class)}
                    aria-pressed={selected === s.id}
                    onClick={() => onSelect(s.id)}
                  >
                    <Token className={s.character.class} size="small" ghost={held} />
                    <span className="roll-name">
                      {s.character.id && s.character.id === leaderCharacterId && (
                        <>
                          <Crown className="roll-crown" />
                          <span className="visually-hidden">Raid leader </span>
                        </>
                      )}
                      {s.character.name}
                      {duty && (
                        <span className={`roll-duty ${duty}`}>
                          {duty === 'main' ? 'MT' : 'OT'}
                          <span className="visually-hidden">{duty === 'main' ? ', main tank' : ', off tank'}</span>
                        </span>
                      )}
                    </span>
                    <span className="roll-role" title={ROLE_WORDS[playedRole(s)].label}>
                      <RoleIcon role={playedRole(s)} size={13} />
                    </span>
                    <span className={`roll-status ${status}`}>{STATUS[status]}</span>
                    {notes?.[s.id] && <span className="roll-note">{notes[s.id]}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="roll-reserves">
        <h2 id="roll-reserves" className="roll-head">
          Reserves <span className="roll-count">{reserves.length}</span>
        </h2>
        {reserves.length === 0 ? (
          <p className="hint">None yet.</p>
        ) : (
          <ol className="plain roll-list">
            {numbered.map(({ s, out, place }, i) => (
              <li
                key={s.id}
                className={`roll-line reserve-line${out ? ' absent' : ''}${selected === s.id ? ' selected' : ''}`}
                data-class={classKey(s.character.class)}
                data-key={s.id}
                onClick={(e) => {
                  if (!(e.target as HTMLElement).closest('.roll-tools')) onSelect(s.id)
                }}
              >
                <span className="roll-pos">{out ? '' : place}</span>
                <Token className={s.character.class} size="small" />
                <button type="button" className="roll-name" aria-pressed={selected === s.id}>
                  {s.character.name}
                </button>
                <span className="roll-role" title={ROLE_WORDS[playedRole(s)].label}>
                  <RoleIcon role={playedRole(s)} size={13} />
                </span>
                <span className={`roll-status ${s.answer}`}>{STATUS[s.answer]}</span>
                {leads && (
                  <span className="roll-tools">
                    <button
                      type="button"
                      className="icon-button bare"
                      aria-label={`Move ${s.character.name} up`}
                      disabled={busy || i === 0}
                      onClick={() => onMove(i, -1)}
                    >
                      <Icon path={ARROW_UP} size={13} />
                    </button>
                    <button
                      type="button"
                      className="icon-button bare"
                      aria-label={`Move ${s.character.name} down`}
                      disabled={busy || i === reserves.length - 1}
                      onClick={() => onMove(i, 1)}
                    >
                      <Icon path={ARROW_DOWN} size={13} />
                    </button>
                    <button
                      type="button"
                      className="button quiet small"
                      aria-label={`Add ${s.character.name} to the team`}
                      disabled={busy || full || out}
                      onClick={() => onAdd(s)}
                    >
                      Add
                    </button>
                  </span>
                )}
                {notes?.[s.id] && <span className="roll-note">{notes[s.id]}</span>}
              </li>
            ))}
          </ol>
        )}
      </section>

    </div>
  )
}

const STATUS: Record<string, string> = { coming: 'Coming', maybe: 'Maybe', absent: "Can't", held: 'Held' }
