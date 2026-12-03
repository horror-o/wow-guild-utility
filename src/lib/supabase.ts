import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

/** False until the Supabase URL and key are set in .env.local or on Vercel. */
export const isConfigured = Boolean(url && key)

export const supabase: SupabaseClient = isConfigured
  ? createClient(url!, key!)
  : (null as unknown as SupabaseClient)
