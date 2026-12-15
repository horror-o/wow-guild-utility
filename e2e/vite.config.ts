import { fileURLToPath } from 'node:url'
import { mergeConfig, type Plugin } from 'vite'
import base from '../vite.config.ts'

const real = fileURLToPath(new URL('../src/lib/supabase.ts', import.meta.url))
const fake = fileURLToPath(new URL('./fake-supabase.ts', import.meta.url))

const fakeSupabase: Plugin = {
  name: 'fake-supabase',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    const found = await this.resolve(source, importer, { ...options, skipSelf: true })
    return found?.id === real ? fake : null
  },
}

// The site as usual, with the made-up guild in place of Supabase.
export default mergeConfig(base, { plugins: [fakeSupabase] })
