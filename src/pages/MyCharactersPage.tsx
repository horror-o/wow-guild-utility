import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { CharacterForm } from '../components/CharacterForm'
import { useConfirm } from '../components/Confirm'
import { CharacterBadge } from '../components/CharacterBadge'
import { LoadingRule, PageLoading } from '../components/Loading'
import {
  canAddCharacter,
  describeSaveError,
  sortCharacters,
  type CharacterInput,
} from '../lib/characters'
import { usePageTitle } from '../lib/hooks'
import { supabase } from '../lib/supabase'
import type { Character } from '../lib/types'
import { useClasses } from '../lib/useClasses'

export function MyCharactersPage() {
  usePageTitle('My characters')
  const { session, loading, refreshPlayer } = useAuth()
  const classes = useClasses()
  const [characters, setCharacters] = useState<Character[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [confirmElement, confirm] = useConfirm()
  const userId = session?.user.id

  const load = useCallback(async () => {
    if (!userId) return
    const { data } = await supabase.from('characters').select('*').eq('owner_id', userId)
    setCharacters(sortCharacters((data ?? []) as Character[]))
    setLoaded(true)
  }, [userId])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) return <PageLoading title="My characters" />
  if (!session) return <Navigate to="/" replace />

  async function add(input: CharacterInput): Promise<string | null> {
    setNotice(null)
    // An officer may have added this character before its player signed in.
    const claim = await supabase.rpc('claim_character', { character_name: input.name })
    if (claim.error) return describeSaveError(claim.error)
    if (claim.data === 'held') return 'An officer is keeping that character for another Discord account.'
    if (claim.data === 'linked') {
      setNotice(`${input.name} was already on the roster. It's yours now.`)
      await load()
      await refreshPlayer()
      return null
    }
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
    if (!(await confirm(`Remove ${character.name}?`, { confirm: 'Remove' }))) return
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
      {confirmElement}
      <h1>My characters</h1>
      {message && <p className="error">{message}</p>}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}

      {!loaded && <LoadingRule />}
      <ul className="character-list">
        {characters.map((c) => (
          <li key={c.id} className="panel">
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

      {loaded && canAddCharacter(characters.length) && (
        <div className="panel">
          <h2>{characters.length === 0 ? 'Add your main' : 'Add a character'}</h2>
          <CharacterForm classes={classes} existing={characters} onSave={add} />
        </div>
      )}
    </section>
  )
}
