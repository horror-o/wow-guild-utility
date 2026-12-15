import { useEffect, useState, type CSSProperties } from 'react'
import { TABLE_ORDER, pinKey, tankDuty, type Formation, type Scene, type Spot } from '../lib/raids'
import { ROLE_WORDS, firstName } from '../lib/characters'
import { classKey, type Boss } from '../lib/icons'
import { BossIcon, Crown } from './Icons'
import { Ground, Lake, Scenery, Swell } from './Scenery'
import { Token } from './Token'

const SCENE_BOSS: Partial<Record<Scene, Boss>> = { barrow: 'yeti', onyxia: 'dragon' }

const PAINT = { tank: 'Tanks', healer: 'Healers', damage: 'Damage' } as const
const DUTY = { main: ['MT', 'main tank'], off: ['OT', 'off tank'] } as const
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
  /** The main tank's signup, once a leader has picked one. */
  mainTank?: string | null
  /** Nothing is booked: the places show faded and can't be picked. */
  preview?: boolean
  /** Places held by a placeholder of a class rather than a character, by pin key. */
  placeholders?: ReadonlySet<string>
  /**
   * The page is still loading its first raid. The table waits off the stage,
   * so it lays itself down for the raid that loads.
   */
  waiting?: boolean
  /** How the table is dressed for the raid. */
  scene?: Scene
}

/** The raid laid out on a tilted table: the boss in the loch at the far end, tanks, then damage, then healers. */
export function SandTable({ board, formation, selected, onSelect, leaderId, mainTank = null, preview, placeholders, waiting, scene }: Props) {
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

  const isMain = (p: (typeof pins)[number]) => p.kind === 'player' && p.signup.id === mainTank
  const threat = tanks.filter((t) => !isMain(t)).map((t) => segment(boss, t)).join('')
  const mainThreat = tanks.filter(isMain).map((t) => segment(boss, t)).join('')
  const heal = healers.flatMap((h) => tanks.map((t) => segment(h, t))).join('')
  let focus = ''
  if (chosen?.kind === 'player' && chosen.role === 'tank') focus = segment(boss, chosen)
  if (chosen?.kind === 'player' && chosen.role === 'healer') focus = tanks.map((t) => segment(chosen, t)).join('')

  return (
    <div className={`table-stage${scene ? ` ${scene}` : ''}${pins.length > 20 ? ' big-raid' : pins.length > 10 ? ' mid-raid' : ''}${opening ? ' opening' : ''}`}>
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
              {scene === 'barrow' && (
                <radialGradient id="loch-ice" cx="50%" cy="20%" r="70%">
                  <stop offset="0" stopColor="var(--ice-1)" />
                  <stop offset="0.6" stopColor="var(--ice-2)" />
                  <stop offset="1" stopColor="var(--ice-3)" />
                </radialGradient>
              )}
              {scene === 'onyxia' && (
                <radialGradient id="loch-lava" cx="50%" cy="10%" r="65%">
                  <stop offset="0" stopColor="var(--lava-1)" />
                  <stop offset="0.5" stopColor="var(--lava-2)" />
                  <stop offset="1" stopColor="var(--lava-3)" />
                </radialGradient>
              )}
            </defs>
            <Ground scene={scene} />
            <Lake scene={scene} />
            <g className="contours">
              <path vectorEffect="non-scaling-stroke" d="M0 18C8 22 12 21 22 21S40 27 48 23 60 18 70 20 88 22 100 17" />
              <path vectorEffect="non-scaling-stroke" d="M0 23C9 27 14 25 23 26S40 31 49 28 62 23 71 25 89 27 100 22" />
              <path vectorEffect="non-scaling-stroke" d="M0 30C10 34 16 31 25 32S41 37 50 34 63 30 72 32 90 33 100 29" />
              <path vectorEffect="non-scaling-stroke" d="M0 70C14 62 24 76 38 72S60 64 72 70 92 78 100 72" />
              <path vectorEffect="non-scaling-stroke" d="M0 80C12 74 26 86 40 82S62 75 74 80 90 88 100 83" />
            </g>
            <Swell scene={scene} />
            <g key={board} className="table-ink">
              {heal && <path className="heal" vectorEffect="non-scaling-stroke" d={heal} />}
              {threat && <path className="threat" vectorEffect="non-scaling-stroke" d={threat} />}
              {mainThreat && <path className="threat main" vectorEffect="non-scaling-stroke" d={mainThreat} />}
              {focus && <path className="focus" vectorEffect="non-scaling-stroke" d={focus} />}
            </g>
          </svg>

          <div key={board} className="table-paint table-ink" aria-hidden="true">
            {TABLE_ORDER.map((role) => {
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
          {scene && <Scenery scene={scene} />}

          {pins.length > 0 && (
            <div className="table-spot" style={at(boss)}>
              <span className="ripple" aria-hidden="true" />
              <span className="ripple late" aria-hidden="true" />
              <div className="standee boss">
                <div className="boss-seal" role="img" aria-label="Boss">
                  <BossIcon boss={(scene && SCENE_BOSS[scene]) ?? 'nessie'} />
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
            const duty = player && !stand ? tankDuty({ ...player, role: pin.role }, mainTank) : null
            const label = stand
              ? player!.character.name === player!.character.class
                ? `Placeholder ${player!.character.class}, ${ROLE_WORDS[pin.role].noun}`
                : `${player!.character.name}, not signed up, ${player!.character.class} ${ROLE_WORDS[pin.role].noun}`
              : player
              ? `${player.character.name}, ${player.character.spec ? player.character.spec + ' ' : ''}${player.character.class}${duty ? `, ${DUTY[duty][1]}` : ''}${lead ? ', raid leader' : ''}${maybe ? ', maybe' : ''}`
              : `Open place, ${ROLE_WORDS[pin.role].noun} wanted`
            return (
              <div
                key={`${board}:${key}`}
                className={`table-spot${on ? ' selected' : ''}`}
                data-key={key}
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
                        {lead && <Crown className="pin-crown" />}
                        <span className="pin-label">{player ? firstName(player.character.name) : 'Open'}</span>
                        {duty && <span className={`pin-duty ${duty}`}>{DUTY[duty][0]}</span>}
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
          {mainThreat && (
            <span>
              <svg width="22" height="6">
                <path d="M0 3h22" stroke="var(--blood)" strokeWidth="2.4" />
              </svg>
              Main tank
            </span>
          )}
          {threat && (
            <span>
              <svg width="22" height="6">
                <path d="M0 3h22" stroke="var(--blood)" strokeWidth="1.6" strokeDasharray="7 5" />
              </svg>
              {mainThreat ? 'Off tank' : 'Tanking'}
            </span>
          )}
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

function segment(a: Spot, b: Spot): string {
  return `M${a.x} ${a.y}L${b.x} ${b.y}`
}
