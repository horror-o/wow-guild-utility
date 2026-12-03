import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { CharacterForm } from '../components/CharacterForm'
import { CharacterBadge } from '../components/CharacterBadge'
import {
  MAX_CHARACTERS_PER_PLAYER,
  canAddCharacter,
  describeSaveError,
  sortCharacters,
  type CharacterInput,
} from '../lib/characters'
import { supabase } from '../lib/supabase'
import type { Character } from '../lib/types'
import { useClasses } from '../lib/useClasses'

export function MyCharactersPage() {
  const { session, loading } = useAuth()
  const classes = useClasses()
  const [characters, setCharacters] = useState<Character[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const userId = session?.user.id

  const load = useCallback(async () => {
    if (!userId) return
    const { data } = await supabase.from('characters').select('*').eq('owner_id', userId)
    setCharacters(sortCharacters((data ?? []) as Character[]))
  }, [userId])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) return null
  if (!session) return <Navigate to="/" replace />

  async function add(input: CharacterInput): Promise<string | null> {
    const { error } = await supabase
      .from('characters')
      .insert({ ...input, spec: input.spec || null, owner_id: userId, is_main: characters.length === 0 })
    if (error) return describeSaveError(error)
    await load()
    return null
  }

  async function update(id: string, input: CharacterInput): Promise<string | null> {
    const { error } = await supabase
      .from('characters')
      .update({ ...input, spec: input.spec || null })
      .eq('id', id)
    if (error) return describeSaveError(error)
    setEditing(null)
    await load()
    return null
  }

  async function remove(character: Character) {
    if (!window.confirm(`Remove ${character.name}?`)) return
    const { error } = await supabase.from('characters').delete().eq('id', character.id)
    setMessage(error ? describeSaveError(error) : null)
    await load()
  }

  async function makeMain(character: Character) {
    const { error } = await supabase.rpc('set_main_character', { character_id: character.id })
    setMessage(error ? describeSaveError(error) : null)
    await load()
  }

  return (
    <section className="stack">
      <h1>My characters</h1>
      <p className="lead">
        Add your main and any alts you'd raid on, up to {MAX_CHARACTERS_PER_PLAYER}. Officers can see which
        characters are yours, so you'll never be put in two raids at the same time.
      </p>
      {message && <p className="error">{message}</p>}

      <ul className="character-list">
        {characters.map((c) => (
          <li key={c.id} className="card">
            {editing === c.id ? (
              <CharacterForm
                classes={classes}
                existing={characters}
                initial={c}
                onSave={(input) => update(c.id, input)}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <div className="character-row">
                <CharacterBadge character={c} />
                <div className="actions">
                  {!c.is_main && (
                    <button type="button" className="button quiet" onClick={() => void makeMain(c)}>
                      Make main
                    </button>
                  )}
                  <button type="button" className="button quiet" onClick={() => setEditing(c.id)}>
                    Edit
                  </button>
                  <button type="button" className="button quiet danger" onClick={() => void remove(c)}>
                    Remove
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      {canAddCharacter(characters.length) ? (
        <div className="card">
          <h2>{characters.length === 0 ? 'Add your main' : 'Add another character'}</h2>
          <CharacterForm classes={classes} existing={characters} onSave={add} />
        </div>
      ) : (
        <p className="hint">
          You have {MAX_CHARACTERS_PER_PLAYER} characters, the most allowed. Remove one to add another.
        </p>
      )}
    </section>
  )
}
