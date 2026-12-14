import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { CharacterBadge } from '../components/CharacterBadge'
import { CharacterForm } from '../components/CharacterForm'
import { useConfirm } from '../components/Confirm'
import { DOWNLOAD, Icon } from '../components/Icons'
import { LoadingRule, PageLoading } from '../components/Loading'
import { canAddCharacter, describeSaveError, sortCharacters, type CharacterInput } from '../lib/characters'
import { downloadGuildData } from '../lib/downloadExport'
import { usePageTitle } from '../lib/hooks'
import { ROLE_LABELS, assignableRoles, canViewNotes, canViewRoster, isOfficer } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import type { AppRole, Character, Player, PlayerNote, WaitingPlayer } from '../lib/types'
import { useClasses } from '../lib/useClasses'

export function RosterPage() {
  usePageTitle('Roster')
  const { player: me, loading, refreshPlayer } = useAuth()
  const classes = useClasses()
  const [players, setPlayers] = useState<Player[]>([])
  const [characters, setCharacters] = useState<Character[]>([])
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [waiting, setWaiting] = useState<Record<string, WaitingPlayer>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [adding, setAdding] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [confirmElement, confirm] = useConfirm()
  const showNotes = canViewNotes(me?.role)
  const officer = isOfficer(me?.role)

  const load = useCallback(async () => {
    const [p, c] = await Promise.all([
      supabase.from('players').select('*').order('display_name'),
      supabase.from('characters').select('*'),
    ])
    setPlayers(((p.data ?? []) as Player[]).sort((a, b) => a.display_name.localeCompare(b.display_name)))
    setCharacters((c.data ?? []) as Character[])
    if (showNotes) {
      const [n, w] = await Promise.all([
        supabase.from('player_notes').select('*'),
        supabase.from('waiting_players').select('*'),
      ])
      setNotes(Object.fromEntries(((n.data ?? []) as PlayerNote[]).map((x) => [x.player_id, x.note])))
      setWaiting(Object.fromEntries(((w.data ?? []) as WaitingPlayer[]).map((x) => [x.player_id, x])))
    }
    setLoaded(true)
  }, [showNotes])

  useEffect(() => {
    if (canViewRoster(me?.role)) void load()
  }, [load, me?.role])

  const byOwner = useMemo(() => {
    const map = new Map<string, Character[]>()
    for (const c of characters) map.set(c.owner_id, [...(map.get(c.owner_id) ?? []), c])
    return map
  }, [characters])

  if (loading) return <PageLoading title="Roster" />
  if (!canViewRoster(me?.role)) return <Navigate to="/" replace />

  function report(failed: { code?: string; message: string } | null, done: string) {
    setError(failed ? describeSaveError(failed) : null)
    setMessage(failed ? null : done)
  }

  async function changeRole(target: Player, role: AppRole) {
    const { error } = await supabase.rpc('set_player_role', { target: target.id, new_role: role })
    report(error, `${target.display_name} is now ${ROLE_LABELS[role].toLowerCase()}.`)
    await load()
    if (target.id === me?.id) await refreshPlayer()
  }

  async function download() {
    setDownloading(true)
    setError(null)
    try {
      const name = await downloadGuildData(me?.display_name ?? '')
      setMessage(`Saved ${name}.`)
    } catch (e) {
      setMessage(null)
      setError(`Couldn't download the data: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setDownloading(false)
    }
  }

  async function saveNote(target: Player, note: string) {
    const { error } = await supabase
      .from('player_notes')
      .upsert({ player_id: target.id, note, updated_by: me?.id, updated_at: new Date().toISOString() })
    report(error, `Saved note for ${target.display_name}.`)
    if (!error) setNotes((current) => ({ ...current, [target.id]: note }))
  }

  async function addWaiting(input: CharacterInput, discord: string, rank: AppRole): Promise<string | null> {
    const { error } = await supabase.rpc('add_waiting_player', {
      character_name: input.name,
      character_class: input.class,
      character_spec: input.spec,
      character_role: input.role,
      character_roles: input.roles,
      discord: discord.trim() || null,
      rank,
      character_ready: input.ready_for_raids,
    })
    if (error) return describeWaitingError(error)
    setAdding(false)
    report(null, `Added ${input.name}.`)
    await load()
    return null
  }

  async function setDiscord(target: Player, discord: string): Promise<string | null> {
    const { error } = await supabase.rpc('set_waiting_discord', { player: target.id, discord: discord.trim() || null })
    if (error) return describeWaitingError(error)
    report(null, `Saved the Discord username for ${firstName(target, byOwner)}.`)
    await load()
    return null
  }

  async function addCharacter(target: Player, input: CharacterInput): Promise<string | null> {
    const { error } = await supabase
      .from('characters')
      .insert({ ...input, spec: input.spec || null, owner_id: target.id, is_main: false })
    if (error) return describeSaveError(error)
    report(null, `Added ${input.name}.`)
    await load()
    return null
  }

  async function removeWaiting(target: Player) {
    const name = firstName(target, byOwner)
    if (!(await confirm(`Remove ${name} and their characters?`, { confirm: 'Remove' }))) return
    const { error } = await supabase.rpc('remove_waiting_player', { player: target.id })
    report(error, `Removed ${name}.`)
    await load()
  }

  const waitingCount = players.filter((p) => !p.has_login).length

  return (
    <section className="stack">
      {confirmElement}
      <div className="page-head roster-head">
        <h1>Roster</h1>
        <div className="roster-tools">
          {officer && !adding && (
            <button type="button" className="button small quiet" onClick={() => setAdding(true)}>
              Add a player
            </button>
          )}
          {showNotes && (
            <button type="button" className="button small" disabled={downloading} onClick={() => void download()}>
              <Icon path={DOWNLOAD} size={14} />
              {downloading ? 'Downloading' : 'Download data'}
            </button>
          )}
        </div>
      </div>
      {loaded ? (
        <p className="hint">
          {players.length} players, {characters.length} characters
          {waitingCount > 0 ? `, ${waitingCount} not signed in yet` : ''}.
        </p>
      ) : (
        <LoadingRule />
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {adding && (
        <WaitingForm
          classes={classes}
          roles={assignableRoles(me?.role)}
          onSave={addWaiting}
          onCancel={() => setAdding(false)}
        />
      )}

      <div className="roster">
        {players.map((p) => {
          const owned = sortCharacters(byOwner.get(p.id) ?? [])
          const roles = assignableRoles(me?.role)
          return (
            <article key={p.id} className={`panel roster-player${p.has_login ? '' : ' waiting'}`}>
              <header>
                <h2>{p.display_name}</h2>
                {roles.length > 0 && p.id !== me?.id ? (
                  <select
                    aria-label={`Rank for ${p.display_name}`}
                    value={p.role}
                    onChange={(e) => void changeRole(p, e.target.value as AppRole)}
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="tag">{ROLE_LABELS[p.role].toUpperCase()}</span>
                )}
              </header>
              {!p.has_login && (
                <WaitingLine
                  key={waiting[p.id]?.discord_username ?? ''}
                  discord={waiting[p.id]?.discord_username ?? null}
                  canEdit={officer}
                  onSave={(discord) => setDiscord(p, discord)}
                />
              )}
              {owned.length === 0 ? (
                <p className="hint">No characters yet.</p>
              ) : (
                <ul className="plain">
                  {owned.map((c) => (
                    <li key={c.id}>
                      <CharacterBadge character={c} />
                    </li>
                  ))}
                </ul>
              )}
              {officer && !p.has_login && (
                <WaitingActions
                  classes={classes}
                  owned={owned}
                  onAdd={(input) => addCharacter(p, input)}
                  onRemove={() => void removeWaiting(p)}
                />
              )}
              {showNotes && (
                <NoteEditor
                  key={`${p.id}:${notes[p.id] ?? ''}`}
                  initial={notes[p.id] ?? ''}
                  onSave={(note) => saveNote(p, note)}
                />
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}

/** Waiting players go by their main until they sign in. */
function firstName(p: Player, byOwner: Map<string, Character[]>): string {
  return sortCharacters(byOwner.get(p.id) ?? [])[0]?.name ?? p.display_name
}

function describeWaitingError(error: { code?: string; message: string }): string {
  if (error.message.includes('waiting_players_discord_username_check')) {
    return 'That isn\'t a Discord username. They are 2 to 32 lower case letters, numbers, dots or underscores.'
  }
  if (error.message.includes('has already signed in')) return 'They have already signed in. Set their rank on their card.'
  if (error.message.includes('is already waiting')) return 'Someone on the roster is already waiting for that Discord username.'
  return describeSaveError(error)
}

function WaitingForm({
  classes,
  roles,
  onSave,
  onCancel,
}: {
  classes: ReturnType<typeof useClasses>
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

/** Not signed in yet, and the Discord username that will link them. */
function WaitingLine({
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
      <span className="tag">NOT SIGNED IN</span>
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

function WaitingActions({
  classes,
  owned,
  onAdd,
  onRemove,
}: {
  classes: ReturnType<typeof useClasses>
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

function NoteEditor({ initial, onSave }: { initial: string; onSave: (note: string) => Promise<void> }) {
  const [note, setNote] = useState(initial)
  const changed = note !== initial
  return (
    <div className="note">
      <label>
        Officer note (private)
        <textarea
          rows={2}
          maxLength={2000}
          value={note}
          placeholder="e.g. prefers to raid with Sam"
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      {changed && (
        <button type="button" className="button quiet" onClick={() => void onSave(note)}>
          Save note
        </button>
      )}
    </div>
  )
}
