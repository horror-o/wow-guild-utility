import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { CharacterBadge } from '../components/CharacterBadge'
import { CharacterForm } from '../components/CharacterForm'
import { DOWNLOAD, Icon, QUILL } from '../components/Icons'
import { LoadingRule, PageLoading } from '../components/Loading'
import { RoleEditor } from '../components/RoleEditor'
import { activityById, hiddenIds, type Activity, type ActivityRow } from '../lib/activity'
import { canAddCharacter, describeSaveError, sortCharacters, type CharacterInput, type RoleSetup } from '../lib/characters'
import { downloadGuildData } from '../lib/downloadExport'
import { usePageTitle } from '../lib/hooks'
import { monthName } from '../lib/time'
import { ROLE_LABELS, assignableRoles, canViewNotes, canViewRoster, isOfficer } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import { PLAYER_COLUMNS, type AppRole, type Character, type Player, type PlayerNote, type WaitingPlayer } from '../lib/types'
import { useClasses } from '../lib/useClasses'
import { useConfirm } from '../lib/useConfirm'

export function RosterPage() {
  usePageTitle('Roster')
  const { player: me, loading, refreshPlayer } = useAuth()
  const classes = useClasses()
  const [players, setPlayers] = useState<Player[]>([])
  const [characters, setCharacters] = useState<Character[]>([])
  const [activity, setActivity] = useState<Map<string, Activity>>(new Map())
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [waiting, setWaiting] = useState<Record<string, WaitingPlayer>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [adding, setAdding] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [savingRole, setSavingRole] = useState<string | null>(null)
  const [confirmElement, confirm] = useConfirm()
  const showNotes = canViewNotes(me?.role)
  const officer = isOfficer(me?.role)

  const load = useCallback(async () => {
    // Characters hidden for 6 months are deleted when an officer opens the roster.
    if (officer) await supabase.rpc('prune_inactive_characters')
    const [p, c, a] = await Promise.all([
      supabase.from('players').select(PLAYER_COLUMNS).order('display_name'),
      supabase.from('characters').select('*'),
      supabase.rpc('character_activity'),
    ])
    setPlayers(((p.data ?? []) as Player[]).sort((a, b) => a.display_name.localeCompare(b.display_name)))
    setCharacters((c.data ?? []) as Character[])
    const seen = activityById((a.data ?? []) as ActivityRow[])
    setActivity(seen)
    setHidden(hiddenIds(seen, new Date()))
    if (showNotes) {
      const [n, w] = await Promise.all([
        supabase.from('player_notes').select('*'),
        supabase.from('waiting_players').select('*'),
      ])
      setNotes(Object.fromEntries(((n.data ?? []) as PlayerNote[]).map((x) => [x.player_id, x.note])))
      setWaiting(Object.fromEntries(((w.data ?? []) as WaitingPlayer[]).map((x) => [x.player_id, x])))
    }
    setLoaded(true)
  }, [showNotes, officer])

  useEffect(() => {
    if (canViewRoster(me?.role)) void load()
  }, [load, me?.role])

  // Characters that stopped raiding drop off the roster into the Inactive list at the bottom.
  const byOwner = useMemo(() => {
    const map = new Map<string, Character[]>()
    for (const c of characters) if (!hidden.has(c.id)) map.set(c.owner_id, [...(map.get(c.owner_id) ?? []), c])
    return map
  }, [characters, hidden])
  const hiddenByOwner = useMemo(() => {
    const map = new Map<string, Character[]>()
    for (const c of characters) if (hidden.has(c.id)) map.set(c.owner_id, [...(map.get(c.owner_id) ?? []), c])
    return map
  }, [characters, hidden])
  // Someone whose characters have all dropped off is only listed under Inactive.
  const listed = useMemo(() => players.filter((p) => byOwner.has(p.id) || !hiddenByOwner.has(p.id)), [players, byOwner, hiddenByOwner])
  const inactive = useMemo(() => players.filter((p) => hiddenByOwner.has(p.id)), [players, hiddenByOwner])

  const ranks = useMemo(
    () => RANK_ORDER.map((rank) => ({ rank, players: listed.filter((p) => p.role === rank) })).filter((g) => g.players.length > 0),
    [listed],
  )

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

  async function changeRoles(c: Character, next: RoleSetup) {
    setSavingRole(c.id)
    const { error } = await supabase
      .from('characters')
      .update({ spec: next.spec || null, role: next.role, roles: next.roles })
      .eq('id', c.id)
    const noun = { tank: 'tank', healer: 'healer', damage: 'damage dealer' }[next.role]
    report(error, `${c.name} is now a ${next.spec ? `${next.spec} ` : ''}${noun}.`)
    await load()
    setSavingRole(null)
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
    if (!error) {
      setNotes((current) => ({ ...current, [target.id]: note }))
      setOpen(null)
    }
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
  const roles = assignableRoles(me?.role)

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
          {listed.length} players, {characters.length - hidden.size} characters
          {waitingCount > 0 ? `, ${waitingCount} not signed in yet` : ''}
          {hidden.size > 0 ? `, ${hidden.size} inactive` : ''}.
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
          roles={roles}
          onSave={addWaiting}
          onCancel={() => setAdding(false)}
        />
      )}

      <div className={`ledger${showNotes ? ' with-notes' : ''}${roles.length > 0 ? ' with-rank' : ''}`}>
        {ranks.map(({ rank, players: group }) => (
          <section key={rank} className="ledger-group" aria-labelledby={`rank-${rank}`}>
            <h2 id={`rank-${rank}`} className="ledger-head">
              <span>{RANK_HEADINGS[rank]}</span>
              <span className="ledger-count">{group.length}</span>
            </h2>
            <ul className="plain ledger-rows">
              {group.map((p) => {
                const owned = sortCharacters(byOwner.get(p.id) ?? [])
                const opens = showNotes || (officer && !p.has_login)
                const isOpen = opens && open === p.id
                const note = notes[p.id] ?? ''
                const toggle = () => setOpen(isOpen ? null : p.id)
                return (
                  <li key={p.id} className={`ledger-row${p.has_login ? '' : ' waiting'}${isOpen ? ' open' : ''}`}>
                    <div
                      className={`ledger-line${opens ? ' opens' : ''}`}
                      onClick={(e) => {
                        if (opens && !(e.target as HTMLElement).closest('button, select, a, input, textarea, label')) toggle()
                      }}
                    >
                      <div className="ledger-who">
                        {opens ? (
                          <button
                            type="button"
                            className="ledger-name"
                            aria-expanded={isOpen}
                            aria-controls={`ledger-${p.id}`}
                            onClick={toggle}
                          >
                            {p.display_name}
                          </button>
                        ) : (
                          <span className="ledger-name">{p.display_name}</span>
                        )}
                        {!p.has_login && <span className="tag">NOT SIGNED IN</span>}
                      </div>
                      {owned.length === 0 ? (
                        <p className="hint ledger-chars">No characters yet.</p>
                      ) : (
                        <ul className="plain ledger-chars">
                          {owned.map((c) => (
                            <li key={c.id}>
                              <CharacterBadge character={c} />
                            </li>
                          ))}
                        </ul>
                      )}
                      {showNotes && (
                        <button
                          type="button"
                          className={`ledger-note${note ? '' : ' empty'}`}
                          aria-label={note ? `Note for ${p.display_name}: ${note}` : `Add a note for ${p.display_name}`}
                          onClick={toggle}
                        >
                          {note ? <span>{note}</span> : <Icon path={QUILL} size={16} />}
                        </button>
                      )}
                      {roles.length > 0 && (
                        <div className="ledger-rank">
                          {p.id !== me?.id ? (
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
                            <span className="tag">YOU</span>
                          )}
                        </div>
                      )}
                    </div>
                    {isOpen && (
                      <div className="ledger-drawer" id={`ledger-${p.id}`}>
                        {officer && owned.length > 0 && (
                          <ul className="plain role-editors" aria-label={`Roles for ${p.display_name}`}>
                            {owned.map((c) => (
                              <RoleEditor
                                key={c.id}
                                character={c}
                                busy={savingRole === c.id}
                                onChange={(next) => void changeRoles(c, next)}
                              />
                            ))}
                          </ul>
                        )}
                        {!p.has_login && (
                          <WaitingLine
                            key={waiting[p.id]?.discord_username ?? ''}
                            discord={waiting[p.id]?.discord_username ?? null}
                            canEdit={officer}
                            onSave={(discord) => setDiscord(p, discord)}
                          />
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
                            key={`${p.id}:${note}`}
                            name={p.display_name}
                            initial={note}
                            onSave={(text) => saveNote(p, text)}
                            onClose={() => setOpen(null)}
                          />
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
        {inactive.length > 0 && (
          <details className="ledger-group inactive-group">
            <summary className="ledger-head">
              <span>Inactive</span>
              <span className="ledger-count">{hidden.size}</span>
            </summary>
            <p className="hint inactive-hint">
              No raid signup in 6 weeks, or 16 for raiders and up. They come back when they sign up again, and are
              deleted 6 months after dropping off.
            </p>
            <ul className="plain ledger-rows">
              {inactive.map((p) => (
                <li key={p.id} className="ledger-row inactive-row">
                  <div className="ledger-line">
                    <div className="ledger-who">
                      <span className="ledger-name">{p.display_name}</span>
                      <span className="tag">{ROLE_LABELS[p.role].toUpperCase()}</span>
                    </div>
                    <ul className="plain ledger-chars">
                      {sortCharacters(hiddenByOwner.get(p.id) ?? []).map((c) => {
                        const a = activity.get(c.id)
                        return (
                          <li key={c.id} className="inactive-char">
                            <CharacterBadge character={c} />
                            {a && <span className="inactive-when">Deleted {shortDate(a.deleteFrom)}</span>}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  )
}

/** "6 May 2027" */
function shortDate(d: Date): string {
  return `${d.getDate()} ${monthName(d.getMonth() + 1)} ${d.getFullYear()}`
}

const RANK_ORDER: AppRole[] = ['gm', 'officer', 'raid_leader', 'raider', 'member']
const RANK_HEADINGS: Record<AppRole, string> = {
  gm: 'Guild master',
  officer: 'Officers',
  raid_leader: 'Raid leaders',
  raider: 'Raiders',
  member: 'Members',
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

/** The Discord username that will link a player who has not signed in yet. */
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

function NoteEditor({
  name,
  initial,
  onSave,
  onClose,
}: {
  name: string
  initial: string
  onSave: (note: string) => Promise<void>
  onClose: () => void
}) {
  const [note, setNote] = useState(initial)
  const box = useRef<HTMLTextAreaElement>(null)
  const changed = note !== initial
  // Open with the caret after the note, ready to add to it.
  useEffect(() => {
    const el = box.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])
  return (
    <form
      className="note"
      onSubmit={(e) => {
        e.preventDefault()
        void onSave(note)
      }}
    >
      <label>
        <span className="visually-hidden">Officer note for {name}</span>
        <textarea
          rows={2}
          maxLength={2000}
          value={note}
          placeholder="Officer note"
          ref={box}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
          }}
        />
      </label>
      <div className="actions">
        {changed && (
          <button type="submit" className="button small">
            Save note
          </button>
        )}
        <button type="button" className="link-button" onClick={onClose}>
          Close
        </button>
      </div>
    </form>
  )
}
