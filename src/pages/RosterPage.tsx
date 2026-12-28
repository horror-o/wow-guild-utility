import { useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { DOWNLOAD, Icon, QUILL } from '../components/Icons'
import { LoadingRule, PageLoading } from '../components/Loading'
import { NoteEditor } from '../components/NoteEditor'
import { RoleEditor } from '../components/RoleEditor'
import { RosterCharacter, RosterHeadings } from '../components/RosterCharacter'
import { Segmented } from '../components/Segmented'
import { WaitingActions, WaitingForm, WaitingLine } from '../components/WaitingPlayer'
import {
  ROLE_VIEWS,
  ROLE_WORDS,
  describeSaveError,
  rolesOf,
  sortCharacters,
  type CharacterInput,
  type RoleSetup,
  type RoleView,
} from '../lib/characters'
import { downloadGuildData } from '../lib/downloadExport'
import { usePageTitle } from '../lib/hooks'
import { ROLE_LABELS, assignableRoles, canViewNotes, canViewRoster, isOfficer } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import type { AppRole, Character, Player } from '../lib/types'
import { useClasses } from '../lib/useClasses'
import { useConfirm } from '../lib/useConfirm'
import { useRoster } from '../lib/useRoster'
import { count, withArticle } from '../lib/words'

export function RosterPage() {
  usePageTitle('Roster')
  const { player: me, loading, refreshPlayer } = useAuth()
  const classes = useClasses()
  const { players, characters, hidden, notes, waiting, loaded, reload, showNote } = useRoster(me?.role)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [view, setView] = useState<RoleView>('all')
  const [savingRole, setSavingRole] = useState<string | null>(null)
  const [confirmElement, confirm] = useConfirm()
  const showNotes = canViewNotes(me?.role)
  const officer = isOfficer(me?.role)

  // Characters that stopped raiding drop off the roster, and so does anyone left with none.
  const byOwner = useMemo(() => {
    const map = new Map<string, Character[]>()
    for (const c of characters) if (!hidden.has(c.id)) map.set(c.owner_id, [...(map.get(c.owner_id) ?? []), c])
    return map
  }, [characters, hidden])
  const listed = useMemo(
    () => players.filter((p) => byOwner.has(p.id) || !characters.some((c) => c.owner_id === p.id)),
    [players, byOwner, characters],
  )

  // With one role picked, only the characters that play it show. An open player
  // stays put, so taking the role off them doesn't close what's being edited.
  const shown = useMemo(() => {
    const map = new Map<string, Character[]>()
    for (const p of listed) {
      const owned = sortCharacters(byOwner.get(p.id) ?? [])
      const plays = view === 'all' ? owned : owned.filter((c) => rolesOf(c).includes(view))
      if (view === 'all' || plays.length > 0) map.set(p.id, plays)
      else if (p.id === open) map.set(p.id, owned)
    }
    return map
  }, [listed, byOwner, view, open])

  const ranks = useMemo(
    () =>
      RANK_ORDER.map((rank) => ({ rank, players: listed.filter((p) => p.role === rank && shown.has(p.id)) })).filter(
        (g) => g.players.length > 0,
      ),
    [listed, shown],
  )

  if (loading) return <PageLoading title="Roster" />
  if (!canViewRoster(me?.role)) return <Navigate to="/" replace />

  function report(failed: { code?: string; message: string } | null, done: string) {
    setError(failed ? describeSaveError(failed) : null)
    setMessage(failed ? null : done)
  }

  async function changeRole(target: Player, role: AppRole) {
    const { error } = await supabase.rpc('set_player_role', { target: target.id, new_role: role })
    report(error, `${target.display_name} is now ${RANK_PHRASE[role]}.`)
    await reload()
    if (target.id === me?.id) await refreshPlayer()
  }

  async function changeRoles(c: Character, next: RoleSetup) {
    setSavingRole(c.id)
    const { error } = await supabase
      .from('characters')
      .update({ spec: next.spec || null, role: next.role, roles: next.roles })
      .eq('id', c.id)
    const noun = ROLE_WORDS[next.role].noun
    report(error, `${c.name} is now ${withArticle(`${next.spec ? `${next.spec} ` : ''}${noun}`)}.`)
    await reload()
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
      showNote(target.id, note)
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
    await reload()
    return null
  }

  async function setDiscord(target: Player, discord: string): Promise<string | null> {
    const { error } = await supabase.rpc('set_waiting_discord', { player: target.id, discord: discord.trim() || null })
    if (error) return describeWaitingError(error)
    report(null, `Saved the Discord username for ${firstName(target, byOwner)}.`)
    await reload()
    return null
  }

  async function addCharacter(target: Player, input: CharacterInput): Promise<string | null> {
    const { error } = await supabase
      .from('characters')
      .insert({ ...input, spec: input.spec || null, owner_id: target.id, is_main: false })
    if (error) return describeSaveError(error)
    report(null, `Added ${input.name}.`)
    await reload()
    return null
  }

  async function removeWaiting(target: Player) {
    const name = firstName(target, byOwner)
    if (!(await confirm(`Remove ${name} and their characters?`, { confirm: 'Remove' }))) return
    const { error } = await supabase.rpc('remove_waiting_player', { player: target.id })
    report(error, `Removed ${name}.`)
    await reload()
  }

  const waitingCount = players.filter((p) => !p.has_login).length

  function summary(): string {
    if (view === 'all') {
      const waiting = waitingCount > 0 ? `, ${waitingCount} not signed in yet` : ''
      return `${count(listed.length, 'player')}, ${count(characters.length - hidden.size, 'character')}${waiting}.`
    }
    const { noun, plural } = ROLE_WORDS[view]
    const playing = characters.filter((c) => !hidden.has(c.id) && rolesOf(c).includes(view))
    const second = playing.filter((c) => c.role !== view).length
    return `${count(playing.length, noun, plural)}${second > 0 ? `, ${second} as a second role` : ''}.`
  }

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
        <div className="roster-filter">
          <Segmented
            className="small"
            label="Show role"
            options={ROLE_VIEWS}
            value={view}
            onChange={(next) => {
              setView(next)
              setOpen(null)
            }}
          />
          <p className="hint" role="status">
            {summary()}
          </p>
        </div>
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
        {ranks.length > 0 && <RosterHeadings notes={showNotes} rank={roles.length > 0} />}
        {ranks.map(({ rank, players: group }) => (
          <section key={rank} className="ledger-group" aria-labelledby={`rank-${rank}`}>
            <h2 id={`rank-${rank}`} className="ledger-head">
              <span>{RANK_HEADINGS[rank]}</span>
              <span className="ledger-count">{group.length}</span>
            </h2>
            <ul className="plain ledger-rows">
              {group.map((p) => {
                const owned = sortCharacters(byOwner.get(p.id) ?? [])
                const rows = shown.get(p.id) ?? []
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
                          {rows.map((c) => (
                            <RosterCharacter key={c.id} character={c} />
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
                            label={<span className="visually-hidden">Officer note for {p.display_name}</span>}
                            placeholder="Officer note"
                            initial={note}
                            maxLength={2000}
                            onSave={(text) => void saveNote(p, text)}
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
      </div>
    </section>
  )
}

const RANK_ORDER: AppRole[] = ['gm', 'officer', 'raid_leader', 'raider', 'member']
/** A rank after "is now", as in "Sam is now an officer". */
const RANK_PHRASE: Record<AppRole, string> = {
  gm: 'GM',
  officer: 'an officer',
  raid_leader: 'a raid leader',
  raider: 'a raider',
  member: 'a member',
}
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
