import { AuthClient } from '@supabase/auth-js'
import { PostgrestClient } from '@supabase/postgrest-js'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

/** False until the Supabase URL and key are set in .env.local or on Vercel. */
export const isConfigured = Boolean(url && key)

/**
 * The two parts of Supabase the site uses: sign-in and the database. Set up the way
 * supabase-js sets them up, without the realtime, storage and functions clients it
 * would bring along.
 */
function connect(url: string, key: string) {
  const base = new URL(url.endsWith('/') ? url : `${url}/`)
  const auth = new AuthClient({
    url: new URL('auth/v1', base).href,
    headers: { Authorization: `Bearer ${key}`, apikey: key },
    // The name supabase-js saves the session under, so the switch signs nobody out.
    storageKey: `sb-${base.hostname.split('.')[0]}-auth-token`,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    flowType: 'implicit',
  })
  const db = new PostgrestClient(new URL('rest/v1', base).href, {
    schema: 'public',
    // Requests go as the signed-in player, or with the public key when nobody is.
    fetch: async (input, init) => {
      const headers = new Headers(init?.headers)
      if (!headers.has('apikey')) headers.set('apikey', key)
      if (!headers.has('Authorization')) {
        const { data } = await auth.getSession()
        headers.set('Authorization', `Bearer ${data.session?.access_token ?? key}`)
      }
      return fetch(input, { ...init, headers })
    },
  })
  return { auth, from: db.from.bind(db), rpc: db.rpc.bind(db) }
}

export const supabase = isConfigured ? connect(url!, key!) : (null as unknown as ReturnType<typeof connect>)
