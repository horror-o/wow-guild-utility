import { useEffect, useState } from 'react'

/** The current time, updated every `ms` milliseconds. */
export function useNow(ms = 30_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), ms)
    return () => window.clearInterval(id)
  }, [ms])
  return now
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const list = window.matchMedia(query)
    const update = () => setMatches(list.matches)
    update()
    list.addEventListener('change', update)
    return () => list.removeEventListener('change', update)
  }, [query])
  return matches
}

/** The browser tab's title. With none, the site's own name. */
export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · Tree Fiddy` : 'Tree Fiddy Raids'
  }, [title])
}
