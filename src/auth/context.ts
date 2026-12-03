import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Player } from '../lib/types'

export interface AuthState {
  session: Session | null
  /** The signed-in person's row in public.players, with their guild role. */
  player: Player | null
  loading: boolean
  signIn: () => Promise<void>
  signOut: () => Promise<void>
  refreshPlayer: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
