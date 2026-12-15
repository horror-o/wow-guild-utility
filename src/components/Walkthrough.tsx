import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * What a scene can do with the hand. Every wait ends early, by throwing, once the
 * walkthrough is skipped or sent back a step. Sent on a step, the waits shorten
 * to a frame each, so the scene plays out at once and leaves the page as it would.
 */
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

interface Props<S> {
  scenes: Scene[]
  /** Called once it has played through or been skipped. */
  onEnd: () => void
  /** The page as the scenes have left it, taken as each scene starts. */
  snapshot: () => S
  /** Puts the page back as it was, to play a scene again. */
  restore: (state: S) => void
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

class Stopped extends Error {}

/** Long enough for the page to draw what the last step changed. */
const frame = (then: () => void) => {
  let t = 0
  const f = requestAnimationFrame(() => {
    t = window.setTimeout(then)
  })
  return () => {
    cancelAnimationFrame(f)
    window.clearTimeout(t)
  }
}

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

/**
 * How long a scene stays up, counted from when its line shows, and the least
 * it stays once the hand is done. A short line goes by with the hand still
 * moving, so it gets a second more.
 */
function readingTime(line: string): { total: number; after: number } {
  const words = line.split(/\s+/).length
  const extra = words <= 12 ? 1000 : 0
  return { total: Math.max(2200, words * 330) + extra, after: 700 + extra }
}

/**
 * A white hand that shows how a page works by doing it, a scene at a time,
 * with a line of text for each. Clicks on the page are held back while it
 * plays: a click moves on a step and a right click goes back one. Escape or
 * Skip ends it.
 */
export function Walkthrough<S>({ scenes, onEnd, snapshot, restore, topInset }: Props<S>) {
  const [hand, setHand] = useState<Hand>({ x: 0, y: 0, ms: 0, ease: GLIDE, shown: false, down: false })
  const [ripples, setRipples] = useState<Ripple[]>([])
  const [step, setStep] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [room, setRoom] = useState(0)
  const skip = useRef<() => void>(() => {})
  const next = useRef<() => void>(() => {})
  const back = useRef<() => void>(() => {})
  const plaque = useRef<HTMLDivElement>(null)
  const [touch] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  // Taken once: the walkthrough plays from start to end with what it was given.
  const [props] = useState(() => ({ scenes, onEnd, snapshot, restore, topInset }))

  useEffect(() => {
    const ctrl = new AbortController()
    const { signal } = ctrl
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let where = { x: 0, y: 0 }
    let rippleId = 0
    // The scene playing now, and how many scenes to hurry through from it.
    let at = 0
    let ahead = 0
    let scene = new AbortController()
    // Cuts short the wait in progress.
    let hurry: (() => void) | null = null
    const still = () => reduced || ahead > 0

    const wait = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        const here = scene.signal
        if (signal.aborted || here.aborted) return reject(new Stopped())
        let cancel = () => {}
        const off = () => {
          cancel()
          hurry = null
          signal.removeEventListener('abort', stop)
          here.removeEventListener('abort', stop)
        }
        const done = () => {
          off()
          resolve()
        }
        const stop = () => {
          off()
          reject(new Stopped())
        }
        const soon = () => {
          cancel()
          hurry = null
          cancel = frame(done)
        }
        signal.addEventListener('abort', stop)
        here.addEventListener('abort', stop)
        if (ahead > 0) {
          soon()
        } else {
          const t = window.setTimeout(done, ms)
          cancel = () => window.clearTimeout(t)
          hurry = soon
        }
      })

    const glide = async (to: { x: number; y: number }, ms: number, ease: string) => {
      where = to
      setHand((h) => ({ ...h, ...to, ms: ahead > 0 ? Math.min(ms, 120) : ms, ease }))
      await wait(ms)
    }

    const reveal = async (...els: Element[]) => {
      // A list that scrolls inside the page is brought round first.
      if (els.map((el) => showInBoxes(el, !still())).some(Boolean)) await wait(still() ? 50 : 600)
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
      window.scrollTo({ top: window.scrollY + shift, behavior: still() ? 'auto' : 'smooth' })
      await wait(still() ? 50 : 700)
    }

    const press = async () => {
      setHand((h) => ({ ...h, down: true }))
      if (!still()) {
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

    // Where each scene found the page, to go back to.
    const marks: S[] = []
    let backTo = 0

    skip.current = () => ctrl.abort()
    next.current = () => {
      ahead++
      hurry?.()
    }
    back.current = () => {
      if (at >= props.scenes.length) return
      ahead = 0
      backTo = Math.max(0, at - 1)
      scene.abort()
    }
    setRoom((plaque.current?.offsetHeight ?? 0) + 40)

    void (async () => {
      try {
        while (at < props.scenes.length) {
          const { line, act } = props.scenes[at]
          setStep(at)
          marks[at] = props.snapshot()
          scene = new AbortController()
          try {
            const said = performance.now()
            await act(tour)
            const { total, after } = readingTime(line)
            await wait(Math.max(after, total - (performance.now() - said)))
            ahead = Math.max(0, ahead - 1)
            at++
          } catch (e) {
            if (signal.aborted || !scene.signal.aborted) throw e
            // Sent back: the page goes back to how that scene found it, and it plays again.
            props.restore(marks[backTo])
            setHand((h) => ({ ...h, down: false }))
            at = backTo
            await new Promise<void>((resolve) => frame(resolve))
          }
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
      else if (e.key === 'ArrowRight') next.current()
      else if (e.key === 'ArrowLeft') back.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      ctrl.abort('gone')
    }
  }, [props, touch])

  const scene = props.scenes[step]

  return createPortal(
    <>
      <div
        className="tour-cover"
        onClick={() => next.current()}
        onContextMenu={(e) => {
          e.preventDefault()
          back.current()
        }}
      />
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
          <span className="tour-hint">{touch ? 'Tap for next' : 'Click for next, right click for back'}</span>
          <span className="tour-buttons">
            {touch && (
              <button type="button" className="tour-button" disabled={step === 0} onClick={() => back.current()}>
                Back
              </button>
            )}
            <button type="button" className="tour-button" onClick={() => skip.current()}>
              Skip
            </button>
          </span>
        </div>
      </div>
    </>,
    document.body,
  )
}
