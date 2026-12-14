import { RAID_ROLES } from '../lib/characters'
import { classKey } from '../lib/icons'
import { isPlaceholder } from '../lib/placeholders'
import { playedRole } from '../lib/raids'
import type { SignupWithCharacter } from '../lib/types'
import { ARROW_DOWN, ARROW_UP, Icon, RoleIcon } from './Icons'
import { Token } from './Token'

const ROLE_ORDER = RAID_ROLES.map((r) => r.value)
const ROLE_LABEL = Object.fromEntries(RAID_ROLES.map((r) => [r.value, r.label]))

interface Props {
  size: number
  /** The team, placeholders included. */
  team: SignupWithCharacter[]
  reserves: SignupWithCharacter[]
  absent: SignupWithCharacter[]
  /** The leading character, to crown. */
  leaderCharacterId: string | null
  selected: string | null
  onSelect: (key: string) => void
  /** Raid leaders and up order the reserves and bring them in. */
  leads: boolean
  busy: boolean
  full: boolean
  onMove: (index: number, by: number) => void
  onAdd: (signup: SignupWithCharacter) => void
}

/** Everyone in the raid at a glance: the team with who is coming, the reserves in order, and who can't make it. */
export function MusterRoll({ size, team, reserves, absent, leaderCharacterId, selected, onSelect, leads, busy, full, onMove, onAdd }: Props) {
  const sorted = [...team].sort(
    (a, b) =>
      ROLE_ORDER.indexOf(playedRole(a)) - ROLE_ORDER.indexOf(playedRole(b)) ||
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
                          <svg className="roll-crown" width="14" height="8" viewBox="0 0 18 10" aria-hidden="true">
                            <path d="M1 9l2-8 4 4 2-5 2 5 4-4 2 8z" fill="var(--gold-bright)" />
                          </svg>
                          <span className="visually-hidden">Raid leader </span>
                        </>
                      )}
                      {s.character.name}
                    </span>
                    <span className="roll-role" title={ROLE_LABEL[playedRole(s)]}>
                      <RoleIcon role={playedRole(s)} size={13} />
                    </span>
                    <span className={`roll-status ${status}`}>{STATUS[status]}</span>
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
            {reserves.map((s, i) => (
              <li key={s.id} className="roll-line reserve-line" data-class={classKey(s.character.class)}>
                <span className="roll-pos">{i + 1}</span>
                <Token className={s.character.class} size="small" />
                <span className="roll-name">{s.character.name}</span>
                <span className="roll-role" title={ROLE_LABEL[playedRole(s)]}>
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
                      disabled={busy || full}
                      onClick={() => onAdd(s)}
                    >
                      Add
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      {absent.length > 0 && (
        <section aria-labelledby="roll-absent">
          <h2 id="roll-absent" className="roll-head">
            Can't make it <span className="roll-count">{absent.length}</span>
          </h2>
          <ul className="plain roll-absent">
            {absent.map((s) => (
              <li key={s.id} data-class={classKey(s.character.class)}>
                <Token className={s.character.class} size="small" />
                {s.character.name}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

const STATUS: Record<string, string> = { coming: 'Coming', maybe: 'Maybe', absent: "Can't", held: 'Held' }
