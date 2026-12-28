import { BOSS_SEALS, ROLE_ICONS, type Boss } from '../lib/icons'
import type { RaidRole } from '../lib/types'

interface IconProps {
  path: string
  size?: number
  className?: string
}

/** A stroke icon in the current text colour. Decorative unless wrapped in something labelled. */
export function Icon({ path, size = 20, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  )
}

export function RoleIcon({ role, size = 16 }: { role: RaidRole; size?: number }) {
  return <Icon path={ROLE_ICONS[role]} size={size} />
}

/** The raid leader's crown. */
export function Crown({ className }: { className: string }) {
  return (
    <svg className={className} width="14" height="8" viewBox="0 0 18 10" aria-hidden="true">
      <path d="M1 9l2-8 4 4 2-5 2 5 4-4 2 8z" fill="var(--gold-bright)" />
    </svg>
  )
}

export function BossIcon({ size = 76, boss = 'nessie' }: { size?: number; boss?: Boss }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {BOSS_SEALS[boss].map((part) => (
        <path
          key={part.d}
          d={part.d}
          strokeWidth={part.fill ? 1 : part.width}
          fill={part.fill ? 'currentColor' : undefined}
        />
      ))}
    </svg>
  )
}

/** The guild tabard: the tree on deep red with gold trim. */
export function Tabard({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 40) / 34} viewBox="0 0 34 40" aria-hidden="true">
      <path d="M2 2h30v20c0 9-7 14-15 16C9 36 2 31 2 22V2z" fill="#7a1612" stroke="#c9a24a" strokeWidth="2.2" />
      <path d="M17 31V20" stroke="#d9b45a" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="17" cy="13" r="6" fill="#d9b45a" />
      <circle cx="11.5" cy="16" r="4" fill="#d9b45a" />
      <circle cx="22.5" cy="16" r="4" fill="#d9b45a" />
    </svg>
  )
}

export const ARROW_LEFT = 'M15 5l-7 7 7 7'
export const ARROW_RIGHT = 'M9 5l7 7-7 7'
export const ARROW_UP = 'M5 15l7-7 7 7'
export const ARROW_DOWN = 'M5 9l7 7 7-7'
export const CLOSE = 'M6 6l12 12M18 6L6 18'
export const MOON = 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z'
export const SUN = 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5'
export const BELL = 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM12 5V3M10 20.5a2.2 2.2 0 0 0 4 0'
export const DOWNLOAD = 'M12 4v11M7 10.5l5 5 5-5M5 19.5h14'
export const TICK = 'M5 12.5l4.5 4.5L19 7'
export const QUILL = 'M19.5 4.5C13 5 8.5 9.5 6.5 17.5L5 20M6.5 17.5c3.5-.6 6.8-2.6 8.8-6M9.4 12.6c2.4 0 4.8-.9 6.9-2.9'
