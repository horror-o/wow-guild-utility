import { OPEN_PLACE_ICON, ROLE_ICONS, classIcon, classKey } from '../lib/icons'
import type { RaidRole } from '../lib/types'
import { Icon } from './Icons'

interface Props {
  /** The character's class, or nothing for an open place. */
  className?: string
  /** For an open place, the role it wants. */
  role?: RaidRole
  size?: 'small' | 'medium' | 'large'
  lead?: boolean
  maybe?: boolean
}

const ICON_SIZE = { small: 12, medium: 16, large: 20 }

/** A class medallion: a diamond in the class colour with the class icon. */
export function Token({ className, role, size = 'large', lead, maybe }: Props) {
  const classes = ['token', size === 'large' ? '' : size, className ? '' : 'open', lead ? 'lead' : '', maybe ? 'maybe' : '']
    .filter(Boolean)
    .join(' ')
  return (
    <span className={classes} data-class={className ? classKey(className) : undefined} aria-hidden="true">
      <Icon path={className ? classIcon(className) : role ? ROLE_ICONS[role] : OPEN_PLACE_ICON} size={ICON_SIZE[size]} />
    </span>
  )
}
