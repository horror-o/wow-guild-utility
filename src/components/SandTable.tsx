import type { CSSProperties } from 'react'
import { pinKey, type Formation, type Spot } from '../lib/raids'
import { firstName } from '../lib/characters'
import { classKey } from '../lib/icons'
import { BossIcon } from './Icons'
import { Token } from './Token'

const ROLE_WORDS = { tank: 'tank', healer: 'healer', damage: 'damage dealer' } as const

interface Props {
  formation: Formation
  selected: string | null
  onSelect: (key: string) => void
  /** The player leading the raid, whose character wears the crown. */
  leaderId: string | null
  /** Nothing is booked: the places show faded and can't be picked. */
  preview?: boolean
}

/** The raid laid out on a tilted table: boss at the far end, tanks, then damage, then healers. */
export function SandTable({ formation, selected, onSelect, leaderId, preview }: Props) {
  const { boss, pins } = formation
  const tanks = pins.filter((p) => p.kind === 'player' && p.role === 'tank')
  const healers = pins.filter((p) => p.kind === 'player' && p.role === 'healer')
  const chosen = pins.find((p) => pinKey(p) === selected)

  const threat = tanks.map((t) => segment(boss, t)).join('')
  const heal = healers.flatMap((h) => tanks.map((t) => segment(h, t))).join('')
  let focus = ''
  if (chosen?.kind === 'player' && chosen.role === 'tank') focus = segment(boss, chosen)
  if (chosen?.kind === 'player' && chosen.role === 'healer') focus = tanks.map((t) => segment(chosen, t)).join('')

  return (
    <div className="table-stage">
      <div className="table-fog" aria-hidden="true" />
      <div className="table-plane">
        <div className="table-grid" aria-hidden="true" />
        <svg className="table-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <g className="contours">
            <path vectorEffect="non-scaling-stroke" d="M36 8C40 1 60 1 64 8S60 18 50 18 32 15 36 8Z" />
            <path vectorEffect="non-scaling-stroke" d="M28 9C33-3 68-3 72 9S66 27 50 27 22 21 28 9Z" />
            <path vectorEffect="non-scaling-stroke" d="M18 12C24-6 78-6 83 12S74 38 50 37 12 30 18 12Z" />
            <path vectorEffect="non-scaling-stroke" d="M0 70C14 62 24 76 38 72S60 64 72 70 92 78 100 72" />
            <path vectorEffect="non-scaling-stroke" d="M0 80C12 74 26 86 40 82S62 75 74 80 90 88 100 83" />
          </g>
          {heal && <path className="heal" vectorEffect="non-scaling-stroke" d={heal} />}
          {threat && <path className="threat" vectorEffect="non-scaling-stroke" d={threat} />}
          {focus && <path className="focus" vectorEffect="non-scaling-stroke" d={focus} />}
        </svg>

        {pins.length > 0 && (
          <div className="table-spot" style={at(boss)}>
            <span className="table-shadow" aria-hidden="true" />
            <div className="standee">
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
          const label = player
            ? `${player.character.name}, ${player.character.spec ? player.character.spec + ' ' : ''}${player.character.class}${lead ? ', raid leader' : ''}${maybe ? ', maybe' : ''}`
            : `Open place, ${ROLE_WORDS[pin.role]} wanted`
          return (
            <div key={key} className={`table-spot${on ? ' selected' : ''}`} style={at(pin)}>
              <span className="table-shadow" aria-hidden="true" />
              <div className="standee">
                <button
                  type="button"
                  className={`pin${on ? ' selected' : ''}`}
                  data-class={player ? classKey(player.character.class) : undefined}
                  style={{ '--delay': `${(0.55 + i * 0.05).toFixed(2)}s` } as CSSProperties}
                  aria-label={label}
                  aria-pressed={on}
                  disabled={preview}
                  onClick={() => onSelect(key)}
                >
                  <span className="pin-lift">
                    <span className="pin-name">
                      {lead && <Crown />}
                      {player ? firstName(player.character.name) : 'Open'}
                    </span>
                    <Token className={player?.character.class} role={pin.role} lead={lead} maybe={maybe} />
                    <span className="pin-stake" />
                  </span>
                </button>
              </div>
            </div>
          )
        })}
      </div>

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

function Crown() {
  return (
    <svg width="14" height="8" viewBox="0 0 18 10" aria-hidden="true" style={{ marginRight: 4, verticalAlign: 1 }}>
      <path d="M1 9l2-8 4 4 2-5 2 5 4-4 2 8z" fill="var(--gold-bright)" />
    </svg>
  )
}

function at(spot: Spot): CSSProperties {
  return { left: `${spot.x}%`, top: `${spot.y}%` }
}

function segment(a: Spot, b: Spot): string {
  return `M${a.x} ${a.y}L${b.x} ${b.y}`
}
