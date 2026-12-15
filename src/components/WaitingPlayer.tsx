import { useState } from 'react'
import { canAddCharacter, type CharacterInput } from '../lib/characters'
import { ROLE_LABELS } from '../lib/permissions'
import type { AppRole, Character, WowClass } from '../lib/types'
import { CharacterForm } from './CharacterForm'

/** The GM or an officer adds someone before they sign in: their main, rank and, if known, Discord username. */
export function WaitingForm({
  classes,
  roles,
  onSave,
  onCancel,
}: {
  classes: WowClass[]
  roles: AppRole[]
  onSave: (input: CharacterInput, discord: string, rank: AppRole) => Promise<string | null>
  onCancel: () => void
}) {
  const [discord, setDiscord] = useState('')
  const [rank, setRank] = useState<AppRole>('raider')
  return (
    <section className="panel waiting-form" aria-label="Add a player">
      <h2>Add a player</h2>
      <div className="waiting-who">
        <label>
          Discord username
          <input
            value={discord}
            onChange={(e) => setDiscord(e.target.value)}
            placeholder="optional"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        <label>
          Rank
          <select value={rank} onChange={(e) => setRank(e.target.value as AppRole)}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <CharacterForm
        classes={classes}
        existing={[]}
        onSave={(input) => onSave(input, discord, rank)}
        onCancel={onCancel}
        submitLabel="Add player"
      />
    </section>
  )
}

/** The Discord username that will link a player who has not signed in yet. */
export function WaitingLine({
  discord,
  canEdit,
  onSave,
}: {
  discord: string | null
  canEdit: boolean
  onSave: (discord: string) => Promise<string | null>
}) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(discord ?? '')
  const [failed, setFailed] = useState<string | null>(null)

  if (editing) {
    return (
      <form
        className="waiting-line"
        onSubmit={(e) => {
          e.preventDefault()
          void onSave(value).then((error) => {
            setFailed(error)
            if (!error) setEditing(false)
          })
        }}
      >
        <label className="grow">
          <span className="visually-hidden">Discord username</span>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Discord username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
          />
        </label>
        <button type="submit" className="button small">
          Save
        </button>
        <button type="button" className="link-button" onClick={() => setEditing(false)}>
          Cancel
        </button>
        {failed && <p className="error">{failed}</p>}
      </form>
    )
  }

  return (
    <p className="waiting-line">
      {canEdit && (
        <>
          <span className="meta">{discord ? `Discord: ${discord}` : 'Links by character name'}</span>
          <button type="button" className="link-button" onClick={() => setEditing(true)}>
            {discord ? 'Change' : 'Add Discord'}
          </button>
        </>
      )}
    </p>
  )
}

export function WaitingActions({
  classes,
  owned,
  onAdd,
  onRemove,
}: {
  classes: WowClass[]
  owned: Character[]
  onAdd: (input: CharacterInput) => Promise<string | null>
  onRemove: () => void
}) {
  const [adding, setAdding] = useState(false)
  if (adding) {
    return (
      <CharacterForm
        classes={classes}
        existing={owned}
        onSave={(input) =>
          onAdd(input).then((error) => {
            if (!error) setAdding(false)
            return error
          })
        }
        onCancel={() => setAdding(false)}
      />
    )
  }
  return (
    <div className="actions">
      {canAddCharacter(owned.length) && (
        <button type="button" className="button quiet small" onClick={() => setAdding(true)}>
          Add character
        </button>
      )}
      <button type="button" className="button quiet small danger" onClick={onRemove}>
        Remove
      </button>
    </div>
  )
}
