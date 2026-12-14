import type { CSSProperties } from 'react'
import type { Scene } from '../lib/raids'

/*
 * What dresses the table for each raid. Every piece is placed by hand, clear
 * of where the raid stands: the far banks, the shore corners and the sides.
 */

/** The far end of the table is the loch, where the boss waits. */
const LOCH = 'M0 0H100V17C88 22 80 15 70 20S56 27 48 23 32 15 22 21 8 22 0 18Z'

/** Drawn on the table before the loch, so the loch covers anything above the shoreline. */
export function Ground({ scene }: { scene?: Scene }) {
  if (scene === 'hyjal') {
    return (
      <g className="ground meadow">
        <path d="M0 12H100V44C97 40 95 36 90 35S82 31 76 32 66 28 58 30 48 27 40 30 30 28 22 32 12 33 6 38 3 42 0 50Z" />
        <path d="M0 48C3 52 5 58 4 64S7 74 5 80 2 86 0 88Z" />
        <path d="M100 42C97 48 96 54 97 60S94 70 96 76 99 82 100 84Z" />
        <path className="tufts" vectorEffect="non-scaling-stroke" d={TUFTS} />
      </g>
    )
  }
  if (scene === 'barrow') {
    return (
      <g className="ground drifts">
        <path d="M0 12H100V20C94 23 88 20 80 22S68 27 60 26 50 29 44 26 34 20 26 23 14 24 6 25 0 22Z" />
        <path d="M0 40C3 44 2 50 4 56S2 64 0 66Z" />
        <path d="M100 30C97 36 98 42 96 48S99 56 100 58Z" />
        <path d="M0 100V89C4 91 9 95 13 100Z" />
        <path d="M100 100H79C85 97 93 94 100 90Z" />
      </g>
    )
  }
  if (scene === 'onyxia') {
    return (
      <g className="ground scorch">
        <path d="M0 12H100V24C92 27 84 24 76 27S62 31 54 30 42 33 34 27 22 29 10 30 0 27Z" />
        <path className="fissure-glow" vectorEffect="non-scaling-stroke" d={FISSURES} />
        <path className="fissure" vectorEffect="non-scaling-stroke" d={FISSURES} />
      </g>
    )
  }
  return null
}

/** Cracks in the floor with the lava showing through, out at the sides and corners. */
const FISSURES = [
  'M0 36L2.5 39 2 43 4.5 47 3.5 52 5.5 56',
  'M2 43L0.5 45',
  'M100 46L97.5 49 98.5 53 96 57 97 62 95.5 65',
  'M98.5 53L100 55',
  'M0 90L3 92.5 5.5 92 8 95.5 9 100',
  'M5.5 92L6.5 89.5',
  'M100 80L97.5 82.5 98.5 85',
].join('')

/** The loch and its banks. Frozen over in the Barrow Deeps, where the boss has broken through, and molten in Onyxia's Lair. */
export function Lake({ scene }: { scene?: Scene }) {
  if (scene === 'barrow') {
    return (
      <>
        <path className="loch frozen" d={LOCH} />
        <path className="cracks" vectorEffect="non-scaling-stroke" d={CRACKS} />
        <g className="banks snow">
          <path vectorEffect="non-scaling-stroke" d="M0 0H34C31 2 27 3 23 5S12 7 8 9 2 11 0 12Z" />
          <path vectorEffect="non-scaling-stroke" d="M100 0H64C68 2 72 4 79 5S92 7 96 9 99 10 100 11Z" />
        </g>
        <path className="sheen" vectorEffect="non-scaling-stroke" d="M28 9h6M66 11h5M18 15h3M80 15h4" />
        <path className="ice-hole" vectorEffect="non-scaling-stroke" d={HOLE} />
        <path className="floe" vectorEffect="non-scaling-stroke" d="M41 9.4L42.8 8.8 43.5 10.3 41.7 10.9ZM57.6 11.6L59.3 11 60 12.4 58.2 13Z" />
      </>
    )
  }
  if (scene === 'onyxia') {
    return (
      <>
        <path className="loch lava" d={LOCH} />
        <path className="crust" vectorEffect="non-scaling-stroke" d={CRUST} />
        <g className="banks basalt">
          <path vectorEffect="non-scaling-stroke" d="M0 0H34L30 3 25 4 21 7 14 7 8 10 3 10 0 13Z" />
          <path vectorEffect="non-scaling-stroke" d="M100 0H66L70 2 74 5 80 5 86 7 92 7 96 9 100 12Z" />
        </g>
      </>
    )
  }
  return (
    <>
      <path className="loch" d={LOCH} />
      {scene === 'hyjal' && (
        <g className="banks">
          <path vectorEffect="non-scaling-stroke" d="M0 0H36C32 3 27 4 21 6S8 9 0 12Z" />
          <path vectorEffect="non-scaling-stroke" d="M100 0H62C66 2 73 5 81 6S94 8 100 10Z" />
        </g>
      )}
    </>
  )
}

/** Swell on open water. With the far banks wooded it keeps clear of them. Ice and lava have none. */
export function Swell({ scene }: { scene?: Scene }) {
  if (scene === 'barrow' || scene === 'onyxia') return null
  const d = scene === 'hyjal' ? 'M14 12h6M36 8h5M58 4h6M76 11h6M88 14h4' : 'M16 9h7M30 13h5M66 6h8M80 12h6M88 5h5'
  return <path className="swell" vectorEffect="non-scaling-stroke" d={d} />
}

/** Plates of cooled rock floating on the lava, clear of the boss. */
const CRUST =
  'M8 13.5L11.5 12.8 12.6 15 9.6 16.2 7.4 15.4ZM18 15.2L21 14.6 22.2 16.4 19.2 17.2ZM24.5 11L28.8 10.2 30.6 12.6 27 14 24 13ZM35.5 9.4L39 8.8 40 11 36.8 11.8ZM60.5 12.6L64.4 12 65.6 14.2 62 15.2ZM74.5 12.4L78.6 11.6 80.2 14 76.6 15.4 74 14.6ZM85 13.6L88 13.2 88.8 15.2 85.8 15.8Z'

/** Where the boss broke up through the ice. */
const HOLE =
  'M44.5 8L46 6 47.5 6.5 49 4.8 51 5.6 52.5 4.9 54 6.4 55.8 7 55 8.8 56.6 10.4 54.5 11.4 53.8 13 51.5 12.4 49.5 13.6 48 12.3 45.8 12.6 46 10.8 44 10Z'

const CRACKS = [
  'M44 9L39 7.5 35 8.5 31 6.5',
  'M56 9.5L61 8 64 9.5 69 7',
  'M47.5 13L46 15.5 42 16.5',
  'M53 12.5L55.5 15 60 15.5 63 17.5',
  'M9 15L14 13 19 14.5 23 12',
  'M76 12L81 13.5 86 12 90 13.5',
  'M36 8.5L37 11.5',
  'M81 13.5L82 16.5',
].join('')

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

type Kind = 'tall' | 'squat' | 'world' | 'crag' | 'spire' | 'boulder' | 'crystal' | 'skull' | 'eggs'
interface Piece {
  x: number
  y: number
  s: number
  kind: Kind
  flip?: boolean
}

/** Listed back to front. */
const PIECES: Record<Scene, Piece[]> = {
  hyjal: [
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
  ],
  barrow: [
    { x: 31.5, y: 1, s: 0.6, kind: 'crystal' },
    { x: 66.5, y: 1, s: 0.55, kind: 'boulder', flip: true },
    { x: 27, y: 1.5, s: 0.8, kind: 'boulder' },
    { x: 70.5, y: 1.5, s: 0.85, kind: 'crystal', flip: true },
    { x: 22.5, y: 2.5, s: 1.05, kind: 'crystal', flip: true },
    { x: 82, y: 2, s: 1.6, kind: 'crag' },
    { x: 9, y: 2.5, s: 1.7, kind: 'crag', flip: true },
    { x: 75.5, y: 3, s: 0.7, kind: 'spire' },
    { x: 94.5, y: 3.5, s: 1.45, kind: 'spire', flip: true },
    { x: 89.5, y: 5, s: 1.05, kind: 'crystal' },
    { x: 17, y: 5.5, s: 0.75, kind: 'boulder' },
    { x: 3, y: 6, s: 1.1, kind: 'crystal', flip: true },
    { x: 86, y: 7, s: 0.65, kind: 'boulder', flip: true },
    { x: 13.5, y: 8, s: 0.65, kind: 'crystal' },
    { x: 98.5, y: 9.5, s: 0.85, kind: 'crystal', flip: true },
    { x: 97, y: 20, s: 1.1, kind: 'crag', flip: true },
    { x: 2.5, y: 21, s: 0.9, kind: 'crystal' },
    { x: 93.5, y: 23, s: 0.6, kind: 'crystal' },
    { x: 5.5, y: 24, s: 0.7, kind: 'boulder', flip: true },
    { x: 2, y: 27, s: 0.5, kind: 'crystal', flip: true },
    { x: 85, y: 97, s: 0.32, kind: 'skull' },
  ],
  onyxia: [
    { x: 31, y: 1, s: 0.6, kind: 'boulder' },
    { x: 68, y: 1, s: 0.75, kind: 'spire', flip: true },
    { x: 26, y: 2, s: 0.85, kind: 'spire' },
    { x: 73, y: 2.5, s: 0.5, kind: 'eggs', flip: true },
    { x: 10, y: 2.5, s: 1.7, kind: 'crag', flip: true },
    { x: 84, y: 2.5, s: 1.55, kind: 'crag' },
    { x: 20, y: 4.5, s: 0.55, kind: 'eggs' },
    { x: 95, y: 4, s: 1.3, kind: 'spire', flip: true },
    { x: 3.5, y: 5, s: 1.2, kind: 'spire' },
    { x: 78.5, y: 5.5, s: 0.65, kind: 'boulder' },
    { x: 15, y: 7, s: 0.7, kind: 'boulder', flip: true },
    { x: 90.5, y: 7.5, s: 0.5, kind: 'eggs' },
    { x: 6, y: 9.5, s: 0.45, kind: 'eggs', flip: true },
    { x: 97, y: 20, s: 0.45, kind: 'eggs', flip: true },
    { x: 2.5, y: 21, s: 1, kind: 'spire' },
    { x: 94.5, y: 22.5, s: 0.55, kind: 'boulder' },
    { x: 5, y: 24, s: 0.38, kind: 'eggs' },
  ],
}

/** Motes over the table: where each starts, how long one takes, and when it begins. */
const MOTES: Record<Scene, number[][]> = {
  // Wisps rise out of the trees.
  hyjal: [
    [9, 13, 9, 0],
    [20, 8, 11, 3.5],
    [5, 27, 10, 6],
    [77, 9, 12, 1.5],
    [90, 11, 9, 5],
    [96, 29, 11, 8],
    [3, 56, 12, 2.5],
    [97, 64, 10, 7],
  ],
  // Snow drifts down onto the ice and the cave floor.
  barrow: [
    [12, 20, 13, 0],
    [30, 9, 15, 6],
    [44, 38, 14, 3],
    [61, 14, 12, 9],
    [70, 52, 15, 1.5],
    [86, 26, 13, 7.5],
    [22, 66, 14, 4.5],
    [93, 74, 12, 11],
    [52, 80, 15, 10],
    [8, 48, 13, 12.5],
    [36, 58, 12, 8],
    [78, 88, 14, 5],
  ],
  // Embers lift off the lava and out of the cracks in the floor.
  onyxia: [
    [14, 15, 7, 0],
    [27, 12, 8, 3],
    [36, 16, 6.5, 5.5],
    [63, 14, 7.5, 1.5],
    [77, 13, 8, 4],
    [87, 15, 6.5, 6.5],
    [3, 45, 7, 2],
    [97, 56, 8, 5],
    [6, 94, 7.5, 3.5],
    [55, 6, 9, 7],
  ],
}

/** The pieces standing on the table, and the motes drifting over it. */
export function Scenery({ scene }: { scene: Scene }) {
  const mote = { hyjal: 'wisp', barrow: 'flake', onyxia: 'ember' }[scene]
  return (
    <div className={`scenery ${scene}`} aria-hidden="true">
      {MOTES[scene].map(([x, y, time, delay]) => (
        <div
          key={`mote:${x}:${y}`}
          className="table-spot"
          style={{ left: `${x}%`, top: `${y}%`, '--time': `${time}s`, '--delay': `${delay}s` } as CSSProperties}
        >
          <span className="drift">
            <span className={mote} />
          </span>
        </div>
      ))}
      {PIECES[scene].map((p) => (
        <div
          key={`${p.x}:${p.y}`}
          className="table-spot"
          style={{ left: `${p.x}%`, top: `${p.y}%`, '--s': p.s } as CSSProperties}
        >
          <span className={`prop-shadow ${p.kind}`} />
          <div className={`prop ${p.kind}${p.flip ? ' flip' : ''}`}>
            <Drawing kind={p.kind} />
          </div>
        </div>
      ))}
    </div>
  )
}

function Drawing({ kind }: { kind: Kind }) {
  switch (kind) {
    case 'world':
      return <WorldTree />
    case 'tall':
      return (
        <svg viewBox="0 0 40 80">
          <path
            className="body"
            d="M20 1L26 13H23L30 26H26L33 40H29L36 54H31L37 66H22V77H18V66H3L9 54H4L11 40H7L14 26H10L17 13H14Z"
          />
          <path className="shade" d="M20 1L26 13H23L30 26H26L33 40H29L36 54H31L37 66H20Z" />
        </svg>
      )
    case 'squat':
      return (
        <svg viewBox="0 0 40 80">
          <path className="body" d="M20 14L28 30H24L33 46H29L38 64H22V76H18V64H2L11 46H7L16 30H12Z" />
          <path className="shade" d="M20 14L28 30H24L33 46H29L38 64H20Z" />
        </svg>
      )
    case 'crag':
      return (
        <svg viewBox="0 0 60 80">
          <path className="body" d="M2 78L6 62 12 52 17 34 24 22 29 34 33 30 38 18 44 34 50 46 55 60 58 78Z" />
          <path className="shade" d="M38 18L44 34 50 46 55 60 58 78H42L40 56 41 36Z" />
          <path className="shade" d="M24 22L29 34 26 46 24 38Z" />
          <path className="snow" d="M15 38L24 22 29 34 27.5 36 24.5 31 21.5 37.5 18 36Z" />
          <path className="snow" d="M34.5 28L38 18 44 34 42.5 35 39.5 29 37 31.5Z" />
          <path className="icicle" d="M18 36L18.9 42 19.8 36.4ZM21.6 37.4L22.3 41.5 23.1 37ZM40.6 31L41.4 37 42.2 32.6ZM43 34.6L43.6 38.6 44.3 34.8Z" />
        </svg>
      )
    case 'spire':
      return (
        <svg viewBox="0 0 40 80">
          <path className="body" d="M4 78L7 60 12 48 15 30 21 8 25 22 29 30 30 40 36 44 35 50 32 52 34 78Z" />
          <path className="shade" d="M21 8L25 22 29 30 30 40 36 44 35 50 32 52 34 78H23L21 54 23 32Z" />
          <path className="snow" d="M14.5 31L21 8 25 22 23.5 25 21.5 22 19 28 16.5 27Z" />
          <path className="snow" d="M29.5 40.5L36 44 35.5 46 31 44Z" />
          <path className="icicle" d="M31.5 51.5L32.6 59 33.8 51ZM34 50L34.7 55.5 35.4 49.6ZM12.2 48L11.4 54 13.4 49.5Z" />
        </svg>
      )
    case 'boulder':
      return (
        <svg viewBox="0 0 40 80">
          <path className="body" d="M2 78L5 66 12 57 22 54 31 58 37 67 38 78Z" />
          <path className="shade" d="M22 54L31 58 37 67 38 78H27L25 65Z" />
          <path className="snow" d="M6 64.5L12 57 22 54 31 58 35.5 64 31 62 27 63.5 22 60 16 62.5 11 61Z" />
          <path className="icicle" d="M10 61.5L10.8 66 11.8 61.6ZM28.5 63.2L29.4 68.5 30.3 63ZM31.5 62.4L32.1 66 32.8 62.6Z" />
        </svg>
      )
    case 'crystal':
      return (
        <svg viewBox="0 0 40 80">
          <path className="body" d="M4 78L3 58 7 49 12 56 13 78Z" />
          <path className="body" d="M27 78L28 52 32 45 37 53 35 78Z" />
          <path className="body" d="M15 78V38L20.5 26 26 38V78Z" />
          <path className="shade" d="M20.5 26L26 38V78H20.5Z" />
          <path className="shade" d="M32 45L37 53 35 78H31.5Z" />
          <path className="glint" d="M17.5 40V60M5.5 58V66" />
        </svg>
      )
    case 'eggs':
      return (
        <svg viewBox="0 40 60 40">
          <ellipse className="body" cx="31" cy="61" rx="11" ry="17" />
          <path className="shade" d="M31 44A11 17 0 0 1 31 78A7 17 0 0 0 31 44Z" />
          <ellipse className="body" cx="15" cy="65" rx="10" ry="13.5" />
          <path className="shade" d="M15 51.5A10 13.5 0 0 1 15 78.5A6.5 13.5 0 0 0 15 51.5Z" />
          <ellipse className="body" cx="45" cy="67" rx="9" ry="11.5" />
          <path className="shade" d="M45 55.5A9 11.5 0 0 1 45 78.5A6 11.5 0 0 0 45 55.5Z" />
          <path className="vein" d="M27 52C30 56 28 60 32 64M11 60C14 63 12 66 16 69M42 62C45 64 44 68 47 70" />
        </svg>
      )
    case 'skull':
      return (
        <svg viewBox="0 0 40 40">
          <path className="body" d="M8 30C3 26 3 17 7 11 11 5 29 5 33 11 37 17 37 26 32 30V36H8Z" />
          <path className="shade" d="M14 24A4 4 0 1 1 14 23.9ZM26 24A4 4 0 1 1 26 23.9ZM20 26L22 31H18Z" />
          <path className="crack" d="M20 6L18 11 21 14" />
          <path className="crack" d="M13 36V32M20 36V32M27 36V32" />
        </svg>
      )
  }
}

/** The big tree on Hyjal: an old trunk forking into a few leafy branches. */
function WorldTree() {
  return (
    <svg viewBox="0 0 160 124">
      <path
        className="trunk"
        d="M46 124L54 121 60 117 64 110 66 100 66 90 68 80 68 70 69 62 62 54 54 46 44 38 34 32 33 29 38 30 48 36 58 44 66 50 72 54 74 44 75 32 77 20 80 20 80 32 81 44 83 52 90 48 100 40 112 32 124 26 126 29 114 36 104 44 96 52 91 60 92 70 92 80 94 90 94 100 96 110 100 117 106 121 116 124H102L97 121 91 120 88 122 86 124H76L74 121 68 120 62 122 58 124Z"
      />
      <path
        className="bark"
        d="M84 57L91 60 92 70 92 80 94 90 94 100 96 110 100 117 106 121 116 124H102L97 121 91 120 88 122 86 124H85L86 112 85 100 86 88 85 76 85 66Z"
      />
      <path className="groove" d="M72 112L71 102 73 94M79 108L80 98 78 90M73 82L72 72 74 64" />
      <path
        className="body"
        d="M14 30L10 25 16 22 14 15 22 16 24 9 31 12 35 6 41 11 48 8 50 15 57 17 53 22 58 26 51 29 47 34 40 31 34 35 28 31 21 34Z"
      />
      <path className="shade" d="M14 30L21 34 28 31 34 35 40 31 47 34 51 29 58 26C43 29 27 30 14 30Z" />
      <path
        className="body"
        d="M104 26L100 21 106 18 104 11 112 12 114 5 121 9 126 3 131 9 138 7 139 14 146 16 142 21 148 25 140 27 136 32 129 29 123 33 117 29 110 31Z"
      />
      <path className="shade" d="M104 26L110 31 117 29 123 33 129 29 136 32 140 27 148 25C131 28 116 28 104 26Z" />
      <path
        className="body"
        d="M56 22L52 17 58 14 56 8 64 8 65 2 72 5 77 0 82 4 88 0 92 5 99 4 99 11 106 13 102 18 107 22 99 24 95 29 88 26 82 30 76 26 69 29 63 25Z"
      />
      <path className="shade" d="M56 22L63 25 69 29 76 26 82 30 88 26 95 29 99 24 107 22C90 25 72 25 56 22Z" />
    </svg>
  )
}
