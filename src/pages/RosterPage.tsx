import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { CharacterBadge } from '../components/CharacterBadge'
import { DOWNLOAD, Icon } from '../components/Icons'
import { sortCharacters } from '../lib/characters'
import { downloadGuildData } from '../lib/downloadExport'
import { ROLE_LABELS, assignableRoles, canViewNotes, canViewRoster } from '../lib/permissions'
import { supabase } from '../lib/supabase'
import type { AppRole, Character, Player, PlayerNote } from '../lib/types'

export function RosterPage() {
  const { player: me, loading, refreshPlayer } = useAuth()
  const [players, setPlayers] = useState<Player[]>([])
  const [characters, setCharacters] = useState<Character[]>([])
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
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

  if (loading) return null
  if (!canViewRoster(me?.role)) return <Navigate to="/" replace />

  async function changeRole(target: Player, role: AppRole) {
    const { error } = await supabase.rpc('set_player_role', { target: target.id, new_role: role })
    setMessage(error ? error.message : `${target.display_name} is now ${ROLE_LABELS[role].toLowerCase()}.`)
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
    setMessage(error ? error.message : `Saved note for ${target.display_name}.`)
    if (!error) setNotes((current) => ({ ...current, [target.id]: note }))
  }

  return (
    <section className="stack">
      <div className="page-head roster-head">
        <h1>Roster</h1>
        {showNotes && (
          <button type="button" className="button small" disabled={downloading} onClick={() => void download()}>
            <Icon path={DOWNLOAD} size={14} />
            {downloading ? 'Downloading' : 'Download data'}
          </button>
        )}
      </div>
      <p className="hint">
        {players.length} players, {characters.length} characters.
      </p>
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

      <div className="roster">
        {players.map((p) => {
          const owned = sortCharacters(byOwner.get(p.id) ?? [])
          const roles = assignableRoles(me?.role)
          return (
            <article key={p.id} className="panel roster-player">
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
                  <span className="tag">{ROLE_LABELS[p.role].toUpperCase()}</span>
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
