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
  return null
}

/** The loch and its banks. Frozen over in the Barrow Deeps, where the boss has broken through. */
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

/** Swell on open water. With the far banks wooded it keeps clear of them, and ice has none. */
export function Swell({ scene }: { scene?: Scene }) {
  if (scene === 'barrow') return null
  const d = scene === 'hyjal' ? 'M14 12h6M36 8h5M58 4h6M76 11h6M88 14h4' : 'M16 9h7M30 13h5M66 6h8M80 12h6M88 5h5'
  return <path className="swell" vectorEffect="non-scaling-stroke" d={d} />
}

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

type Kind = 'tall' | 'squat' | 'world' | 'crag' | 'spire' | 'boulder' | 'crystal' | 'skull'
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
}

/** The pieces standing on the table, and the motes drifting over it. */
export function Scenery({ scene }: { scene: Scene }) {
  const mote = scene === 'hyjal' ? 'wisp' : 'flake'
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
          className="body"
          d="M10 88C2 84 4 76 14 74 12 66 26 62 36 66 42 58 58 58 66 62 74 56 90 56 96 62 106 56 122 58 126 66 138 64 150 70 146 78 158 82 154 90 144 92 124 90 104 92 80 90S28 94 10 88Z"
        />
        <path className="shade" d="M10 88C28 94 60 90 80 90S130 92 154 90C134 86 104 86 80 86S30 86 10 88Z" />
        <path
          className="body"
          d="M24 62C16 58 20 50 30 50 30 42 44 38 52 42 58 34 74 34 80 40 88 34 104 36 108 44 118 42 128 48 124 54 136 56 136 64 124 66 106 68 94 64 80 66S40 68 24 62Z"
        />
        <path className="shade" d="M24 62C40 68 66 66 80 66S112 68 128 65C112 62 96 61 80 62S40 62 24 62Z" />
        <path
          className="body"
          d="M44 38C38 34 42 26 52 26 54 18 64 14 72 18 78 10 92 12 94 20 104 18 112 26 108 32 116 36 110 42 100 42 90 44 86 40 78 42S54 44 44 38Z"
        />
        <path className="shade" d="M44 38C54 44 70 42 78 42S98 44 110 41C98 38 88 38 78 38S56 39 44 38Z" />
      </g>
    </svg>
  )
}
