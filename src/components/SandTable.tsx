import { useEffect, useState, type CSSProperties } from 'react'
import { pinKey, type Formation, type Spot } from '../lib/raids'
import { firstName } from '../lib/characters'
import { classKey } from '../lib/icons'
import { BossIcon } from './Icons'
import { Token } from './Token'

const ROLE_WORDS = { tank: 'tank', healer: 'healer', damage: 'damage dealer' } as const
const PAINT = { tank: 'Tanks', healer: 'Healers', damage: 'Damage' } as const
/** Set once the table has been laid this session, so it isn't laid again. */
const LAID = 'tf-table-laid'

function laidBefore(): boolean {
  try {
    return sessionStorage.getItem(LAID) === '1'
  } catch {
    return false
  }
}

interface Props {
  /** The raid or plan on the table. Another one sets its pieces out afresh. */
  board: string
  formation: Formation
  selected: string | null
  onSelect: (key: string) => void
  /** The player leading the raid, whose character wears the crown. */
  leaderId: string | null
  /** Nothing is booked: the places show faded and can't be picked. */
  preview?: boolean
  /** Places held by a placeholder of a class rather than a character, by pin key. */
  placeholders?: ReadonlySet<string>
  /**
   * The page is still loading its first raid. The table waits off the stage,
   * so it lays itself down for the raid that loads.
   */
  waiting?: boolean
  /** Dress the table for a raid: Hyjal brings grass and forest round the loch. */
  theme?: 'hyjal'
}

/** The raid laid out on a tilted table: the boss in the loch at the far end, tanks, then damage, then healers. */
export function SandTable({ board, formation, selected, onSelect, leaderId, preview, placeholders, waiting, theme }: Props) {
  const { boss, pins, bands } = formation
  const at = (spot: Spot): CSSProperties => ({ left: `${spot.x}%`, top: `${spot.y}%` })

  // The first table of a session is laid down and its pieces drop in. After
  // that, and on every other raid, the pieces just rise out of the sand.
  const [opening, setOpening] = useState(() => !laidBefore())
  const [laidWith, setLaidWith] = useState<string | null>(null)
  if (opening && !waiting && laidWith === null) setLaidWith(board)
  if (opening && laidWith !== null && board !== laidWith) setOpening(false)
  useEffect(() => {
    if (!opening || waiting) return
    try {
      sessionStorage.setItem(LAID, '1')
    } catch {
      // Private windows may refuse. The table is laid again next time, which is fine.
    }
    const id = window.setTimeout(() => setOpening(false), 2600)
    return () => window.clearTimeout(id)
  }, [opening, waiting])
  const beat = opening ? Math.min(0.05, 1.2 / pins.length) : Math.min(0.03, 0.3 / pins.length)
  const delay = (i: number) => `${((opening ? 0.55 : 0) + i * beat).toFixed(3)}s`

  const tanks = pins.filter((p) => p.kind === 'player' && p.role === 'tank')
  const healers = pins.filter((p) => p.kind === 'player' && p.role === 'healer')
  const chosen = pins.find((p) => pinKey(p) === selected)

  const threat = tanks.map((t) => segment(boss, t)).join('')
  const heal = healers.flatMap((h) => tanks.map((t) => segment(h, t))).join('')
  let focus = ''
  if (chosen?.kind === 'player' && chosen.role === 'tank') focus = segment(boss, chosen)
  if (chosen?.kind === 'player' && chosen.role === 'healer') focus = tanks.map((t) => segment(chosen, t)).join('')

  return (
    <div className={`table-stage${theme ? ` ${theme}` : ''}${pins.length > 20 ? ' big-raid' : pins.length > 10 ? ' mid-raid' : ''}${opening ? ' opening' : ''}`}>
      <div className="table-mist" aria-hidden="true" />
      <div className="table-fog" aria-hidden="true" />
      {!waiting && (
        <div className="table-plane">
          <div className="table-grid" aria-hidden="true" />
          <svg className="table-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <radialGradient id="loch-water" cx="50%" cy="20%" r="70%">
                <stop offset="0" stopColor="var(--water-1)" />
                <stop offset="0.6" stopColor="var(--water-2)" />
                <stop offset="1" stopColor="var(--water-3)" />
              </radialGradient>
            </defs>
            {theme === 'hyjal' && <Meadow />}
            <path className="loch" d={LOCH} />
            {theme === 'hyjal' && (
              <g className="banks">
                <path vectorEffect="non-scaling-stroke" d="M0 0H36C32 3 27 4 21 6S8 9 0 12Z" />
                <path vectorEffect="non-scaling-stroke" d="M100 0H62C66 2 73 5 81 6S94 8 100 10Z" />
              </g>
            )}
            <g className="contours">
              <path vectorEffect="non-scaling-stroke" d="M0 18C8 22 12 21 22 21S40 27 48 23 60 18 70 20 88 22 100 17" />
              <path vectorEffect="non-scaling-stroke" d="M0 23C9 27 14 25 23 26S40 31 49 28 62 23 71 25 89 27 100 22" />
              <path vectorEffect="non-scaling-stroke" d="M0 30C10 34 16 31 25 32S41 37 50 34 63 30 72 32 90 33 100 29" />
              <path vectorEffect="non-scaling-stroke" d="M0 70C14 62 24 76 38 72S60 64 72 70 92 78 100 72" />
              <path vectorEffect="non-scaling-stroke" d="M0 80C12 74 26 86 40 82S62 75 74 80 90 88 100 83" />
            </g>
            <path className="swell" vectorEffect="non-scaling-stroke" d={theme === 'hyjal' ? SWELL_BANKS : SWELL} />
            <g key={board} className="table-ink">
              {heal && <path className="heal" vectorEffect="non-scaling-stroke" d={heal} />}
              {threat && <path className="threat" vectorEffect="non-scaling-stroke" d={threat} />}
              {focus && <path className="focus" vectorEffect="non-scaling-stroke" d={focus} />}
            </g>
          </svg>

          <div key={board} className="table-paint table-ink" aria-hidden="true">
            {(['tank', 'damage', 'healer'] as const).map((role) => {
              const band = bands[role]
              if (!band) return null
              return (
                <span key={role} style={{ top: `${(band[0] + band[1]) / 2}%` }}>
                  {PAINT[role]}
                </span>
              )
            })}
          </div>
          <Compass />
          {theme === 'hyjal' && <Forest />}

          {pins.length > 0 && (
            <div className="table-spot" style={at(boss)}>
              <span className="ripple" aria-hidden="true" />
              <span className="ripple late" aria-hidden="true" />
              <div className="standee boss">
                <div className="boss-seal" role="img" aria-label="Boss">
                  <BossIcon />
                </div>
              </div>
            </div>
          )}

          {pins.map((pin, i) => {
            const key = pinKey(pin)
            const on = key === selected
            const player = pin.kind === 'player' ? pin.signup : null
            const lead = Boolean(player && leaderId && player.player_id === leaderId)
            const maybe = player?.answer === 'maybe'
            const stand = Boolean(player && placeholders?.has(key))
            const label = stand
              ? player!.character.name === player!.character.class
                ? `Placeholder ${player!.character.class}, ${ROLE_WORDS[pin.role]}`
                : `${player!.character.name}, not signed up, ${player!.character.class} ${ROLE_WORDS[pin.role]}`
              : player
              ? `${player.character.name}, ${player.character.spec ? player.character.spec + ' ' : ''}${player.character.class}${lead ? ', raid leader' : ''}${maybe ? ', maybe' : ''}`
              : `Open place, ${ROLE_WORDS[pin.role]} wanted`
            return (
              <div
                key={`${board}:${key}`}
                className={`table-spot${on ? ' selected' : ''}`}
                style={{ ...at(pin), '--delay': delay(i) } as CSSProperties}
              >
                <span className="table-shadow" aria-hidden="true" />
                <div className="standee">
                  <button
                    type="button"
                    className={`pin${on ? ' selected' : ''}${stand ? ' placeholder' : ''}`}
                    data-class={player ? classKey(player.character.class) : undefined}
                    aria-label={label}
                    aria-pressed={on}
                    disabled={preview}
                    onClick={() => onSelect(key)}
                  >
                    <span className="pin-lift">
                      <span className="pin-name">
                        {lead && <Crown />}
                        <span className="pin-label">{player ? firstName(player.character.name) : 'Open'}</span>
                      </span>
                      <Token className={player?.character.class} role={pin.role} lead={lead} maybe={maybe} ghost={stand} />
                      <span className="pin-stake" />
                    </span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {(tanks.length > 0 || healers.length > 0) && (
        <div className="table-legend" aria-hidden="true">
          <span>
            <svg width="22" height="6">
              <path d="M0 3h22" stroke="var(--blood)" strokeWidth="1.6" strokeDasharray="7 5" />
            </svg>
            Tanking
          </span>
          <span>
            <svg width="22" height="6">
              <path d="M0 3h22" stroke="var(--heal-line)" strokeWidth="1.2" strokeDasharray="2 6" />
            </svg>
            Healing
          </span>
        </div>
      )}
    </div>
  )
}

/** The far end of the table is the loch, where the boss waits. */
const LOCH = 'M0 0H100V17C88 22 80 15 70 20S56 27 48 23 32 15 22 21 8 22 0 18Z'
const SWELL = 'M16 9h7M30 13h5M66 6h8M80 12h6M88 5h5'
/** With the far banks wooded, the swell keeps to open water. */
const SWELL_BANKS = 'M14 12h6M36 8h5M58 4h6M76 11h6M88 14h4'

/** Grass on the shore and up the sides, and tufts across it. Hand placed, clear of the pins. */
function Meadow() {
  return (
    <g className="meadow">
      <path d="M0 12H100V44C97 40 95 36 90 35S82 31 76 32 66 28 58 30 48 27 40 30 30 28 22 32 12 33 6 38 3 42 0 50Z" />
      <path d="M0 48C3 52 5 58 4 64S7 74 5 80 2 86 0 88Z" />
      <path d="M100 42C97 48 96 54 97 60S94 70 96 76 99 82 100 84Z" />
      <path className="tufts" vectorEffect="non-scaling-stroke" d={TUFTS} />
    </g>
  )
}

const TUFTS = [
  [3, 33],
  [8, 30],
  [14, 29.5],
  [27, 26.5],
  [36, 27.5],
  [44, 25.5],
  [57, 27],
  [63, 25.5],
  [72, 28.5],
  [84, 30],
  [91, 32],
  [96, 37],
  [2, 58],
  [3.5, 72],
  [98, 52],
  [97, 68],
]
  .map(([x, y]) => `M${x} ${y}l.3-1.4M${x + 0.5} ${y}l0-1.8M${x + 1} ${y}l-.3-1.3`)
  .join('')

/**
 * Pines on the far banks and by the shore, and the World Tree over the left
 * bank. Listed back to front, every one clear of where the raid stands.
 */
const TREES: { x: number; y: number; s: number; kind: 'tall' | 'squat' | 'world'; flip?: boolean }[] = [
  { x: 65, y: 1, s: 0.5, kind: 'squat' },
  { x: 28, y: 1.5, s: 0.65, kind: 'tall', flip: true },
  { x: 31.5, y: 1.5, s: 0.45, kind: 'squat' },
  { x: 75.5, y: 1.5, s: 0.85, kind: 'tall', flip: true },
  { x: 68.5, y: 2, s: 0.6, kind: 'tall' },
  { x: 82, y: 2, s: 1, kind: 'tall' },
  { x: 22, y: 2.5, s: 0.75, kind: 'tall', flip: true },
  { x: 89, y: 3, s: 1.15, kind: 'tall' },
  { x: 72, y: 3.5, s: 0.75, kind: 'squat' },
  { x: 12.5, y: 4, s: 2.5, kind: 'world' },
  { x: 96, y: 4, s: 1.2, kind: 'tall', flip: true },
  { x: 25.5, y: 4.5, s: 0.6, kind: 'squat', flip: true },
  { x: 5, y: 5, s: 0.8, kind: 'squat' },
  { x: 79, y: 5, s: 0.65, kind: 'squat', flip: true },
  { x: 19, y: 5.5, s: 0.55, kind: 'tall' },
  { x: 85.5, y: 5.5, s: 0.8, kind: 'squat', flip: true },
  { x: 92.5, y: 7, s: 0.9, kind: 'squat' },
  { x: 98.5, y: 8.5, s: 0.7, kind: 'squat', flip: true },
  { x: 2, y: 9, s: 1.05, kind: 'tall' },
  { x: 6.5, y: 10, s: 0.7, kind: 'tall', flip: true },
  { x: 97.5, y: 19.5, s: 0.9, kind: 'tall', flip: true },
  { x: 1.8, y: 20.5, s: 0.85, kind: 'tall' },
  { x: 94.5, y: 21, s: 0.6, kind: 'squat' },
  { x: 4.5, y: 23.5, s: 0.6, kind: 'squat', flip: true },
  { x: 98.5, y: 25, s: 0.65, kind: 'squat' },
  { x: 2.5, y: 27, s: 0.5, kind: 'tall', flip: true },
]

/** A few wisps drifting up out of the trees: where, how long one rise takes, and when it starts. */
const WISPS = [
  [9, 13, 9, 0],
  [20, 8, 11, 3.5],
  [5, 27, 10, 6],
  [77, 9, 12, 1.5],
  [90, 11, 9, 5],
  [96, 29, 11, 8],
  [3, 56, 12, 2.5],
  [97, 64, 10, 7],
]

function Forest() {
  return (
    <div className="forest" aria-hidden="true">
      {WISPS.map(([x, y, time, delay]) => (
        <div
          key={`wisp:${x}:${y}`}
          className="table-spot"
          style={{ left: `${x}%`, top: `${y}%`, '--time': `${time}s`, '--delay': `${delay}s` } as CSSProperties}
        >
          <span className="wisp-rise">
            <span className="wisp" />
          </span>
        </div>
      ))}
      {TREES.map((t) => (
        <div
          key={`${t.x}:${t.y}`}
          className="table-spot"
          style={{ left: `${t.x}%`, top: `${t.y}%`, '--s': t.s } as CSSProperties}
        >
          <span className={`tree-shadow ${t.kind}`} />
          <div className={`tree ${t.kind}${t.flip ? ' flip' : ''}`}>
            {t.kind === 'world' ? <WorldTree /> : <Pine squat={t.kind === 'squat'} />}
          </div>
        </div>
      ))}
    </div>
  )
}

function Pine({ squat }: { squat: boolean }) {
  return squat ? (
    <svg viewBox="0 0 40 80">
      <path className="leaf" d="M20 14L28 30H24L33 46H29L38 64H22V76H18V64H2L11 46H7L16 30H12Z" />
      <path className="shade" d="M20 14L28 30H24L33 46H29L38 64H20Z" />
    </svg>
  ) : (
    <svg viewBox="0 0 40 80">
      <path
        className="leaf"
        d="M20 1L26 13H23L30 26H26L33 40H29L36 54H31L37 66H22V77H18V66H3L9 54H4L11 40H7L14 26H10L17 13H14Z"
      />
      <path className="shade" d="M20 1L26 13H23L30 26H26L33 40H29L36 54H31L37 66H20Z" />
    </svg>
  )
}

/** Nordrassil: a broad trunk holding up layer on layer of canopy. */
function WorldTree() {
  return (
    <svg viewBox="0 26 160 124">
      <path
        className="trunk"
        d="M42 150C60 147 68 138 70 126 72 112 72 100 75 80H85C88 100 88 112 90 126 92 138 100 147 118 150Z"
      />
      <g transform="translate(0 20)">
        <path
          className="leaf"
          d="M10 88C2 84 4 76 14 74 12 66 26 62 36 66 42 58 58 58 66 62 74 56 90 56 96 62 106 56 122 58 126 66 138 64 150 70 146 78 158 82 154 90 144 92 124 90 104 92 80 90S28 94 10 88Z"
        />
        <path className="shade" d="M10 88C28 94 60 90 80 90S130 92 154 90C134 86 104 86 80 86S30 86 10 88Z" />
        <path
          className="leaf"
          d="M24 62C16 58 20 50 30 50 30 42 44 38 52 42 58 34 74 34 80 40 88 34 104 36 108 44 118 42 128 48 124 54 136 56 136 64 124 66 106 68 94 64 80 66S40 68 24 62Z"
        />
        <path className="shade" d="M24 62C40 68 66 66 80 66S112 68 128 65C112 62 96 61 80 62S40 62 24 62Z" />
        <path
          className="leaf"
          d="M44 38C38 34 42 26 52 26 54 18 64 14 72 18 78 10 92 12 94 20 104 18 112 26 108 32 116 36 110 42 100 42 90 44 86 40 78 42S54 44 44 38Z"
        />
        <path className="shade" d="M44 38C54 44 70 42 78 42S98 44 110 41C98 38 88 38 78 38S56 39 44 38Z" />
      </g>
    </svg>
  )
}

function Compass() {
  return (
    <svg className="table-compass" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="44" />
      <circle cx="60" cy="60" r="38" strokeDasharray="2 4" />
      <path className="star" d="M60 10L67 53 110 60 67 67 60 110 53 67 10 60 53 53Z" />
      <path className="north" d="M60 10L67 53H53Z" />
      <text x="60" y="7" textAnchor="middle">
        N
      </text>
    </svg>
  )
}

function Crown() {
  return (
    <svg className="pin-crown" width="14" height="8" viewBox="0 0 18 10" aria-hidden="true">
      <path d="M1 9l2-8 4 4 2-5 2 5 4-4 2 8z" fill="var(--gold-bright)" />
    </svg>
  )
}

function segment(a: Spot, b: Spot): string {
  return `M${a.x} ${a.y}L${b.x} ${b.y}`
}
