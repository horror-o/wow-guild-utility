// Stroke icons drawn for the site, on a 24 by 24 grid. Class colours live in
// index.css so light mode can darken them.

const CLASS_ICONS: Record<string, string> = {
  Warrior: 'M5 21L15.5 6.5M12.5 4.5c3-1.5 7 .5 7.5 5-2.5 1-5 .3-6.5-1.2S12 6.5 12.5 4.5z',
  Rogue: 'M19.5 4.5L11 13l-1.5-1.5L18 3h1.5zM8 11l5 5M10.5 13.5L5 19',
  Hunter: 'M6 3c7 1 13 7 15 15M6 3l15 15M3 21l10-10M13 11h-3.5M13 11v3.5',
  Mage: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5',
  Warlock:
    'M12 21c-3.5 0-6-2.5-6-6 0-4 4-6 4-10 2 1.5 3 3.5 3 5.5 1-.5 2-2 2-3 2 2 3 4.5 3 7.5 0 3.5-2.5 6-6 6z',
  Priest: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  Druid: 'M5 19c0-8 5-14 14-14 0 9-6 14-14 14zM5 19l8-8',
  Shaman: 'M13 2L5 14h6l-1 8 8-12h-6l1-8z',
  Paladin: 'M12 3l7 2.8V11c0 4.6-3 8.2-7 10-4-1.8-7-5.4-7-10V5.8L12 3zM12 7.5v9M8.5 11h7',
}

/** For a class added later in the wow_classes table. */
const UNKNOWN_CLASS_ICON = 'M12 4l8 8-8 8-8-8z'

export const ROLE_ICONS = {
  tank: 'M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z',
  healer: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z',
  damage: 'M8.9 13.7l9.3-9.3L21 3l-1.4 2.8-9.3 9.3M6.1 11.7l6.2 6.2M9.2 14.8l-3.5 3.5M3.1 19.4a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0',
} as const

export const OPEN_PLACE_ICON = 'M12 7v10M7 12h10'

export const CALENDAR_ICON = 'M4 6h16v14H4zM4 10.5h16M8.5 3.5V8M15.5 3.5V8'

/** One stroke of a boss seal. Fine lines set a width; fangs and horns are filled. */
export interface BossPart {
  d: string
  width?: number
  fill?: boolean
}

export type Boss = 'nessie' | 'yeti' | 'dragon'

/**
 * The boss seals, all drawn on one frame: head on the left, neck up, back in the water.
 * Nessie is a nod to the guild's name. The yeti breaks through the Barrow Deeps ice and
 * the dragon folds a wing over Onyxia's lava.
 */
export const BOSS_SEALS: Record<Boss, BossPart[]> = {
  nessie: [
    {
      d: 'M4.6 17c0-3 .5-4.6.6-7H3c-1.2 0-1.9-1.1-1.3-2.1C2.6 4.2 4.6 2.6 6.6 2.6c2.2 0 3.4 1.7 3.4 3.9 0 4-1.7 6.5-1.7 10.5M6.7 7.3h.01M11 17c0-3.4 1.2-5 2.5-5s2.5 1.6 2.5 5M18 17c0-2.2 1-3.4 2.1-3.4.8 0 1.4.5 1.7 1.3M1.5 17h21M3 20.6c1.3-.9 2.5-.9 3.8 0s2.5.9 3.8 0 2.5-.9 3.8 0 2.5.9 3.8 0',
    },
    { d: 'M5 5.85l2.4-1.35', width: 1.2 },
  ],
  yeti: [
    {
      d: 'M4.6 17c0-3 .5-4.6.6-7H3c-1.2 0-1.9-1.1-1.3-2.1C2.6 4.2 4.6 2.6 6.6 2.6c2.2 0 3.4 1.7 3.4 3.9l.9 2.5-.95 0 .65 2.6-1.1-.2.6 2.5-1.1-.1c-.3 1-.6 2-.6 3.2M6.7 7.3h.01M11.8 17.4c.1-3.2 1.2-4.8 2.5-4.8s2.4 1.6 2.5 4.8M18.2 17.4c0-2.2 1-3.4 2.1-3.4.8 0 1.4.5 1.7 1.3M1.5 17.4l2.4-1.2M9.3 16.3l2.2 1.1h11M3 20.6h5M13.6 20.6h7.4',
    },
    { d: 'M5 5.85l2.4-1.35', width: 1.2 },
    { d: 'M2.5 10h1l-.5 1.5zM3.9 10h1l-.5 1.5zM7.3 2.8c1.6-1.4 3.9-1.3 5.2-2.3.4 2.2-1.2 3.8-3.1 3.6z', fill: true },
  ],
  dragon: [
    {
      d: 'M4.6 17c0-3 .5-4.6.6-7H2.4c-1 0-1.4-1-.8-1.8C2.6 4.4 4.6 2.6 6.6 2.6c2.2 0 3.4 1.7 3.4 3.9 0 4-1.7 6.5-1.7 10.5M6.7 7.3h.01M8.7 3.4l3.6-1.4-1.9 2.5M9.8 5.4l3.1-.4-2.4 1.8M11.2 17c.3-4.2 1.6-7.6 4-9.6.2 1.9 1.1 3 2.5 3.4-.5.9-.4 1.8.3 2.4-.9.5-1.3 1.6-1.1 3.8M18.6 17c.3-1.4 1.1-2.2 2.1-2.2.6 0 1.1.3 1.4.8l1-.3-.4 1.1M1.5 17h21',
    },
    {
      d: 'M5 5.85l2.4-1.35M15.2 7.4l-.8 9.6M17.7 10.8l-2.4 6.2M18 13.2l-2 3.8M3 20.6c1.3-.9 2.5-.9 3.8 0s2.5.9 3.8 0 2.5-.9 3.8 0 2.5.9 3.8 0',
      width: 1.2,
    },
  ],
}

export function classIcon(className: string): string {
  return CLASS_ICONS[className] ?? UNKNOWN_CLASS_ICON
}

/** The value for data-class, which index.css uses to pick the class colour. */
export function classKey(className: string): string {
  return className.toLowerCase().replace(/[^a-z]/g, '')
}
