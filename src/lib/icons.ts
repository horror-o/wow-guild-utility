// Stroke icons drawn for the site, on a 24 by 24 grid. Class colours live in
// index.css so light mode can darken them.

export const CLASS_ICONS: Record<string, string> = {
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
export const UNKNOWN_CLASS_ICON = 'M12 4l8 8-8 8-8-8z'

export const ROLE_ICONS = {
  tank: 'M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z',
  healer: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z',
  damage: 'M14.5 3.5L20 3l-.5 5.5L9 19l-4-4zM5 15l-2 2 4 4 2-2M7 17l-3 3',
} as const

export const OPEN_PLACE_ICON = 'M12 7v10M7 12h10'

/** The boss seal: Nessie on the loch, a nod to the guild's name. */
export const BOSS_ICON =
  'M4.6 17c0-3 .5-4.6.6-7H3c-1.2 0-1.9-1.1-1.3-2.1C2.6 4.2 4.6 2.6 6.6 2.6c2.2 0 3.4 1.7 3.4 3.9 0 4-1.7 6.5-1.7 10.5M6.7 7.3h.01M11 17c0-3.4 1.2-5 2.5-5s2.5 1.6 2.5 5M18 17c0-2.2 1-3.4 2.1-3.4.8 0 1.4.5 1.7 1.3M1.5 17h21M3 20.6c1.3-.9 2.5-.9 3.8 0s2.5.9 3.8 0 2.5-.9 3.8 0 2.5.9 3.8 0'

/** Nessie's scowl, drawn finer than the rest. */
export const BOSS_BROW = 'M5 5.85l2.4-1.35'

export function classIcon(className: string): string {
  return CLASS_ICONS[className] ?? UNKNOWN_CLASS_ICON
}

/** The value for data-class, which index.css uses to pick the class colour. */
export function classKey(className: string): string {
  return className.toLowerCase().replace(/[^a-z]/g, '')
}
