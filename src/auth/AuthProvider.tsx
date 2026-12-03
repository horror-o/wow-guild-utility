import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Player } from '../lib/types'
import { AuthContext } from './context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [player, setPlayer] = useState<Player | null>(null)
  const [loading, setLoading] = useState(true)

  const loadPlayer = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setPlayer(null)
      return
    }
    const { data } = await supabase.from('players').select('*').eq('id', userId).maybeSingle()
    setPlayer(data as Player | null)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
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
      options: { redirectTo: window.location.origin + window.location.pathname },
    })
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setPlayer(null)
  }, [])

  const refreshPlayer = useCallback(() => loadPlayer(session?.user.id), [loadPlayer, session])

  return (
    <AuthContext.Provider value={{ session, player, loading, signIn, signOut, refreshPlayer }}>
      {children}
    </AuthContext.Provider>
  )
}
