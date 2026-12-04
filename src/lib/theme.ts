import { useCallback, useState } from 'react'

export type Theme = 'dark' | 'light'

const KEY = 'tf-theme'

/** Dark by default. index.html applies a saved choice before the page draws. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  )
  const toggle = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // Private windows can refuse storage. The choice then lasts until reload.
    }
    setTheme(next)
  }, [theme])
  return [theme, toggle]
}
