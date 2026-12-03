import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { CharacterBadge } from '../components/CharacterBadge'
import { RAID_ROLES, sortCharacters } from '../lib/characters'
import { ROLE_LABELS, assignableRoles, canViewNotes, canViewRoster } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import type { AppRole, Character, Player, PlayerNote } from '../lib/types'

export function RosterPage() {
  const { player: me, loading, refreshPlayer } = useAuth()
  const [players, setPlayers] = useState<Player[]>([])
  const [characters, setCharacters] = useState<Character[]>([])
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const showNotes = canViewNotes(me?.role)

  const load = useCallback(async () => {
    const [p, c] = await Promise.all([
      supabase.from('players').select('*').order('display_name'),
      supabase.from('characters').select('*'),
    ])
    setPlayers((p.data ?? []) as Player[])
    setCharacters((c.data ?? []) as Character[])
    if (showNotes) {
      const { data } = await supabase.from('player_notes').select('*')
      setNotes(Object.fromEntries(((data ?? []) as PlayerNote[]).map((n) => [n.player_id, n.note])))
    }
  }, [showNotes])

  useEffect(() => {
    if (canViewRoster(me?.role)) void load()
  }, [load, me?.role])

  const byOwner = useMemo(() => {
    const map = new Map<string, Character[]>()
    for (const c of characters) map.set(c.owner_id, [...(map.get(c.owner_id) ?? []), c])
    return map
  }, [characters])

  const readyByRole = useMemo(
    () =>
      RAID_ROLES.map((r) => ({
        ...r,
        count: characters.filter((c) => c.role === r.value && c.level === 60 && c.ready_for_raids).length,
      })),
    [characters],
  )

  if (loading) return null
  if (!canViewRoster(me?.role)) return <Navigate to="/" replace />

  async function changeRole(target: Player, role: AppRole) {
    const { error } = await supabase.rpc('set_player_role', { target: target.id, new_role: role })
    setMessage(error ? error.message : `${target.display_name} is now ${ROLE_LABELS[role].toLowerCase()}.`)
    await load()
    if (target.id === me?.id) await refreshPlayer()
  }

  async function saveNote(target: Player, note: string) {
    const { error } = await supabase
      .from('player_notes')
      .upsert({ player_id: target.id, note, updated_by: me?.id, updated_at: new Date().toISOString() })
    setMessage(error ? error.message : `Saved note for ${target.display_name}.`)
    if (!error) setNotes((current) => ({ ...current, [target.id]: note }))
  }

  return (
    <section className="stack">
      <h1>Roster</h1>
      <p className="lead">
        {players.length} players, {characters.length} characters. Ready at 60:{' '}
        {readyByRole.map((r, i) => (
          <span key={r.value}>
            {i > 0 && ', '}
            {r.count} {r.label.toLowerCase()}
          </span>
        ))}
        .
      </p>
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}

      <div className="roster">
        {players.map((p) => {
          const owned = sortCharacters(byOwner.get(p.id) ?? [])
          const roles = assignableRoles(me?.role, p.role)
          return (
            <article key={p.id} className="card roster-player">
              <header>
                <h2>{p.display_name}</h2>
                {roles.length > 0 && p.id !== me?.id ? (
                  <select
                    aria-label={`Role for ${p.display_name}`}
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
                  <span className="badge">{ROLE_LABELS[p.role]}</span>
                )}
              </header>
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

function NoteEditor({ initial, onSave }: { initial: string; onSave: (note: string) => Promise<void> }) {
  const [note, setNote] = useState(initial)
  const changed = note !== initial
  return (
    <div className="note">
      <label>
        Officer note <span className="hint">only officers and the GM can see this</span>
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
