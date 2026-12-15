import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/** What a scene can do with the hand. Every wait ends early, by throwing, once the walkthrough is skipped. */
export interface Tour {
  /** True on touch screens, to say tap rather than click. */
  touch: boolean
  wait(ms: number): Promise<void>
  /** Shows the hand on `el` without gliding there. */
  appear(el: Element): Promise<void>
  /** Glides the hand to `el`, scrolling it into view first. `at` is how far across and down, 0.5 for the middle. */
  move(el: Element, ms?: number, at?: [number, number]): Promise<void>
  /** A straight run at an even pace, for dragging. */
  slide(el: Element, ms: number, at?: [number, number]): Promise<void>
  /** Scrolls so that all of these are in view together, before a drag across them. */
  reveal(...els: Element[]): Promise<void>
  /** Presses down, with rings spreading out from the fingertip. */
  press(): Promise<void>
  release(): Promise<void>
  /** Moves to `el` and clicks it. `onPress` runs as the finger goes down. */
  click(el: Element, onPress?: () => void): Promise<void>
}

export interface Scene {
  line: string
  act: (tour: Tour) => Promise<void>
}

interface Props {
  scenes: Scene[]
  /** Called once it has played through or been skipped. */
  onEnd: () => void
  /** Space kept clear at the top of the window, under anything that sticks there. */
  topInset?: () => number
}

interface Hand {
  x: number
  y: number
  ms: number
  ease: string
  shown: boolean
  down: boolean
}

interface Ripple {
  id: number
  x: number
  y: number
}

const GLIDE = 'cubic-bezier(0.45, 0, 0.25, 1)'
/** Two clicks this close together skip it. */
const SKIP_WINDOW = 2000

class Skipped extends Error {}

/** True inside something sticky or fixed. A box laid out as `display: contents` sticks to nothing. */
function pinned(el: Element): boolean {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const { position, display } = getComputedStyle(e)
    if (display !== 'contents' && (position === 'sticky' || position === 'fixed')) return true
  }
  return false
}

/**
 * Scrolls any box that `el` sits in and that scrolls by itself, such as a long
 * list in a panel, so that `el` shows in it. The window is left alone.
 * True if anything had to move.
 */
function showInBoxes(el: Element, smooth: boolean): boolean {
  let moved = false
  for (let box = el.parentElement; box && box !== document.body; box = box.parentElement) {
    const { overflowY } = getComputedStyle(box)
    if ((overflowY !== 'auto' && overflowY !== 'scroll') || box.scrollHeight <= box.clientHeight) continue
    const r = el.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    if (r.top >= b.top && r.bottom <= b.bottom) continue
    box.scrollTo({ top: box.scrollTop + (r.top + r.bottom) / 2 - (b.top + b.bottom) / 2, behavior: smooth ? 'smooth' : 'auto' })
    moved = true
  }
  return moved
}

function pageAt(el: Element, [fx, fy]: [number, number] = [0.5, 0.5]) {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width * fx + window.scrollX, y: r.top + r.height * fy + window.scrollY }
}

/** Reading time for a line: slow enough for anyone to follow. */
function readingTime(line: string): number {
  return Math.max(2200, line.split(/\s+/).length * 330)
}

/**
 * A white hand that shows how a page works by doing it, a scene at a time,
 * with a line of text for each. Clicks on the page are held back while it
 * plays: two within two seconds, or Escape, skip it.
 */
export function Walkthrough({ scenes, onEnd, topInset }: Props) {
  const [hand, setHand] = useState<Hand>({ x: 0, y: 0, ms: 0, ease: GLIDE, shown: false, down: false })
  const [ripples, setRipples] = useState<Ripple[]>([])
  const [step, setStep] = useState(0)
  const [nudge, setNudge] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [room, setRoom] = useState(0)
  const skip = useRef<() => void>(() => {})
  const plaque = useRef<HTMLDivElement>(null)
  const lastClick = useRef(-Infinity)
  const nudgeTimer = useRef(0)
  const [touch] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  // Taken once: the walkthrough plays from start to end with what it was given.
  const [props] = useState(() => ({ scenes, onEnd, topInset }))

  useEffect(() => {
    const ctrl = new AbortController()
    const { signal } = ctrl
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let where = { x: 0, y: 0 }
    let rippleId = 0

    const wait = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        if (signal.aborted) return reject(new Skipped())
        const t = window.setTimeout(resolve, ms)
        signal.addEventListener(
          'abort',
          () => {
            window.clearTimeout(t)
            reject(new Skipped())
          },
          { once: true },
        )
      })

    const glide = async (to: { x: number; y: number }, ms: number, ease: string) => {
      where = to
      setHand((h) => ({ ...h, ...to, ms, ease }))
      await wait(ms)
    }

    const reveal = async (...els: Element[]) => {
      // A list that scrolls inside the page is brought round first.
      if (els.map((el) => showInBoxes(el, !still)).some(Boolean)) await wait(still ? 50 : 600)
      // Anything stuck to the window is in view already, and scrolling will not move it.
      const loose = els.filter((el) => !pinned(el))
      if (loose.length === 0) return
      const rects = loose.map((el) => el.getBoundingClientRect())
      const top = Math.min(...rects.map((r) => r.top))
      const bottom = Math.max(...rects.map((r) => r.bottom))
      const clearTop = (props.topInset?.() ?? 0) + 16
      const clearBottom = window.innerHeight - (plaque.current?.offsetHeight ?? 0) - 40
      if (top >= clearTop && bottom <= clearBottom) return
      const room = clearBottom - clearTop
      // Centre it in the clear band, or line up its top when it will not fit.
      const shift = bottom - top > room ? top - clearTop : (top + bottom) / 2 - (clearTop + clearBottom) / 2
      window.scrollTo({ top: window.scrollY + shift, behavior: still ? 'auto' : 'smooth' })
      await wait(still ? 50 : 700)
    }

    const press = async () => {
      setHand((h) => ({ ...h, down: true }))
      if (!still) {
        const id = ++rippleId
        setRipples((r) => [...r, { id, ...where }])
        window.setTimeout(() => setRipples((r) => r.filter((x) => x.id !== id)), 2600)
      }
      await wait(160)
    }

    const release = async () => {
      setHand((h) => ({ ...h, down: false }))
      await wait(160)
    }

    const tour: Tour = {
      touch,
      wait,
      reveal,
      press,
      release,
      async appear(el) {
        await reveal(el)
        where = pageAt(el)
        setHand((h) => ({ ...h, ...where, ms: 0, shown: true }))
        await wait(500)
      },
      async move(el, ms = 1100, at) {
        await reveal(el)
        await glide(pageAt(el, at), ms, GLIDE)
      },
      async slide(el, ms, at) {
        await glide(pageAt(el, at), ms, 'linear')
      },
      async click(el, onPress) {
        await tour.move(el)
        await wait(250)
        await press()
        onPress?.()
        await wait(150)
        await release()
      },
    }

    skip.current = () => ctrl.abort()
    setRoom((plaque.current?.offsetHeight ?? 0) + 40)

    void (async () => {
      try {
        for (let i = 0; i < props.scenes.length; i++) {
          const { line, act } = props.scenes[i]
          setStep(i)
          const said = performance.now()
          await act(tour)
          await wait(Math.max(700, readingTime(line) - (performance.now() - said)))
        }
        setHand((h) => ({ ...h, shown: false }))
        setLeaving(true)
        await wait(500)
      } catch {
        // Taken off the page, by navigating away or by React trying effects twice: nothing to end.
        // Anything else, a skip or a scene that went wrong, ends it so the page is never left covered.
        if (signal.reason === 'gone') return
      }
      props.onEnd()
    })()

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') ctrl.abort()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      ctrl.abort('gone')
      window.clearTimeout(nudgeTimer.current)
    }
  }, [props, touch])

  function onClick() {
    const now = performance.now()
    if (now - lastClick.current < SKIP_WINDOW) {
      skip.current()
      return
    }
    lastClick.current = now
    setNudge(true)
    window.clearTimeout(nudgeTimer.current)
    nudgeTimer.current = window.setTimeout(() => setNudge(false), SKIP_WINDOW)
  }

  const verb = touch ? 'Tap' : 'Click'
  const scene = props.scenes[step]

  return createPortal(
    <>
      <div className="tour-cover" onClick={onClick} />
      <div className="tour-layer" aria-hidden="true">
        {ripples.map((r) => (
          <span key={r.id} className="tour-ripple" style={{ left: r.x, top: r.y }}>
            <i />
            <i />
            <i />
          </span>
        ))}
        <div
          className={`tour-hand${hand.shown ? ' shown' : ''}${hand.down ? ' down' : ''}`}
          style={{
            transform: `translate(${hand.x}px, ${hand.y}px)`,
            transitionDuration: `${hand.ms}ms, 400ms`,
            transitionTimingFunction: `${hand.ease}, ease`,
          }}
        >
          <svg viewBox="0 0 26 32">
            <path
              className="tour-hand-body"
              d="M7 3.6a2.2 2.2 0 0 1 4.4 0V12a2 2 0 0 1 4 .4 1.9 1.9 0 0 1 3.8.9 1.8 1.8 0 0 1 3.6 1V21c0 4.6-3.2 8-8 8h-2.4c-2.6 0-4.2-1.2-5.6-3L2.3 19.6c-.9-1.3-.6-2.9.6-3.7 1.2-.8 2.7-.5 3.6.6l.5.9Z"
            />
            <path className="tour-hand-folds" d="M11.4 12v3.4M15.4 12.4v3.4M19.2 13.3v3.2" />
          </svg>
        </div>
      </div>
      {/* Room at the foot of the page, so the last things on it can scroll up clear of the plaque. */}
      <div className="tour-room" style={{ height: room }} />
      <div ref={plaque} className={`tour-plaque${leaving ? ' leaving' : ''}`}>
        <p key={step} className="tour-line" aria-live="polite">
          {scene.line}
        </p>
        <div className="tour-foot">
          <span className="tour-pips" aria-hidden="true">
            {props.scenes.map((_, i) => (
              <i key={i} className={i < step ? 'done' : i === step ? 'now' : undefined} />
            ))}
          </span>
          <span className={`tour-skip${nudge ? ' nudge' : ''}`}>
            {nudge ? `${verb} again to skip` : `${verb} twice to skip`}
          </span>
        </div>
      </div>
    </>,
    document.body,
  )
}
