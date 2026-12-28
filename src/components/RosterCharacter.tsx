import { specList } from '../lib/characters'
import { classKey } from '../lib/icons'
import type { Character } from '../lib/types'
import { RoleMarks } from './CharacterBadge'
import { Icon, TICK } from './Icons'
import { Token } from './Token'

/** The roster's column headings. Each cell says what it holds, so screen readers skip these. */
export function RosterHeadings({ notes, rank }: { notes: boolean; rank: boolean }) {
  return (
    <div className="roster-headings" aria-hidden="true">
      <span className="col-player">Player</span>
      <span>Character</span>
      <span className="col-kind">Class</span>
      <span className="col-kind">Spec</span>
      <span>Role</span>
      <span className="col-tick">Main</span>
      <span className="col-tick">Raid ready</span>
      {notes && <span className="col-note">Note</span>}
      {rank && <span className="col-rank">Rank</span>}
    </div>
  )
}

/** One character on the roster, a cell to each column. */
export function RosterCharacter({ character: c }: { character: Character }) {
  return (
    <li className="roster-character" data-class={classKey(c.class)}>
      <span className="roster-character-name">
        <Token className={c.class} size="small" />
        <strong>{c.name}</strong>
      </span>
      <span className="roster-character-kind">
        <span>{c.class}</span>
        <span>{specList(c.spec).join(', ') || 'Any spec'}</span>
      </span>
      <RoleMarks character={c} named />
      <span className="col-tick">{c.is_main && <Tick label="Main" />}</span>
      <span className="col-tick good">{c.ready_for_raids && <Tick label="Raid ready" />}</span>
    </li>
  )
}

function Tick({ label }: { label: string }) {
  return (
    <>
      <Icon path={TICK} size={16} />
      <span className="visually-hidden">{label}</span>
    </>
  )
}
