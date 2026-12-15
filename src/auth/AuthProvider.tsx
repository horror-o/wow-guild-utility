import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { PLAYER_COLUMNS, type Player } from '../lib/types'
import { AuthContext } from './context'

// The last player row this browser saw, so a returning visitor's pages and nav
// draw straight away instead of waiting on the database.
const CACHE_KEY = 'tf-player'

function cachedPlayer(userId: string | undefined): Player | null {
  if (!userId) return null
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as Player | null
    return saved?.id === userId ? saved : null
  } catch {
    return null
  }
}

function cachePlayer(player: Player | null) {
  try {
    if (player) localStorage.setItem(CACHE_KEY, JSON.stringify(player))
    else localStorage.removeItem(CACHE_KEY)
  } catch {
    // Private windows can refuse storage. Pages then wait on the database as before.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [player, setPlayer] = useState<Player | null>(null)
  const [loading, setLoading] = useState(true)

  const loadPlayer = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setPlayer(null)
      return
    }
    const { data, error } = await supabase.from('players').select(PLAYER_COLUMNS).eq('id', userId).maybeSingle()
    if (error) return
    setPlayer(data as Player | null)
    cachePlayer(data as Player | null)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      const saved = cachedPlayer(data.session?.user.id)
      if (saved) {
        setPlayer(saved)
        setLoading(false)
      }
      await loadPlayer(data.session?.user.id)
      setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      // Supabase advises against awaiting other Supabase calls inside this callback.
      setTimeout(() => void loadPlayer(next?.user.id), 0)
    })
    return () => listener.subscription.unsubscribe()
  }, [loadPlayer])

  const signIn = useCallback(async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'discord',
      options: {
        redirectTo: window.location.origin + window.location.pathname,
        // Supabase asks Discord for "identify email" by default. We only use the
        // Discord name, id and avatar, so ask for "identify" alone and Discord
        // stops listing the email address on its consent screen. Needs "Allow
        // users without an email" turned on for Discord in Supabase Auth.
        queryParams: { scope: 'identify' },
      },
    })
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setPlayer(null)
    cachePlayer(null)
  }, [])

  const refreshPlayer = useCallback(() => loadPlayer(session?.user.id), [loadPlayer, session])

  return (
    <AuthContext.Provider value={{ session, player, loading, signIn, signOut, refreshPlayer }}>
      {children}
    </AuthContext.Provider>
  )
}
