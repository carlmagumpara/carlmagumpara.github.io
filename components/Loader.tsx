import { useEffect, useRef, useState } from 'react'
import { InkLogo } from './InkLogo'

// Total time the splash stays on screen (ms), the fallback exit length when
// there is no header logo to fly to, and the flight from centre to header.
const LOAD_DURATION = 3000
const EXIT_DURATION = 700
const FLIGHT_DURATION = 800

type LoaderProps = {
  /** Called once the splash is fully gone, so on-screen animations can start. */
  onDone?: () => void
}

export function Loader({ onDone }: LoaderProps) {
  const [progress, setProgress] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [removed, setRemoved] = useState(false)
  const visualRef = useRef<HTMLDivElement>(null)

  // Lock scrolling only while the splash is actually on screen. When `removed`
  // flips to true this effect's cleanup runs and restores the page scrollbar —
  // the component itself stays mounted, so a cleanup on the timer effect below
  // would never fire on load completion.
  useEffect(() => {
    if (removed) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [removed])

  useEffect(() => {
    if (removed) onDone?.()
  }, [removed, onDone])

  useEffect(() => {
    let frame = 0
    let start: number | null = null

    function tick(time: number) {
      if (start === null) start = time
      const elapsed = time - start
      setProgress(Math.min(100, Math.round((elapsed / LOAD_DURATION) * 100)))

      if (elapsed < LOAD_DURATION) {
        frame = requestAnimationFrame(tick)
      } else {
        setLeaving(true)
      }
    }

    frame = requestAnimationFrame(tick)

    return () => cancelAnimationFrame(frame)
  }, [])

  // On exit the monogram flies into the header's logo slot and hands over to
  // it. Without a slot (or with reduced motion) it just leaves.
  useEffect(() => {
    if (!leaving) return

    const mark = visualRef.current?.querySelector<HTMLElement>('.loader-mark')
    // The header renders one slot per layout; pick the one currently visible.
    const slot = Array.from(document.querySelectorAll<HTMLElement>('[data-brand-slot]')).find(
      (element) => element.getClientRects().length > 0
    )

    if (!mark || !slot) {
      const timer = window.setTimeout(() => setRemoved(true), EXIT_DURATION)
      return () => window.clearTimeout(timer)
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const duration = reduceMotion ? 1 : FLIGHT_DURATION

    const from = mark.getBoundingClientRect()
    const to = slot.getBoundingClientRect()
    const dx = to.left + to.width / 2 - (from.left + from.width / 2)
    const dy = to.top + to.height / 2 - (from.top + from.height / 2)
    const scale = to.width / from.width
    const landed = `translate(${dx}px, ${dy}px) scale(${scale})`

    const fly = mark.animate(
      [
        { transform: 'translate(0, 0) scale(1)', opacity: 1, offset: 0 },
        { transform: landed, opacity: 1, offset: 0.8 },
        { transform: landed, opacity: 0, offset: 1 }
      ],
      { duration, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' }
    )
    slot.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: duration * 0.25,
      delay: duration * 0.75,
      fill: 'forwards'
    })

    fly.finished.then(() => setRemoved(true)).catch(() => {})
    return () => fly.cancel()
  }, [leaving])

  if (removed) return null

  return (
    <div
      className="loader-overlay"
      data-leaving={leaving}
      role="status"
      aria-live="polite"
      aria-label="Loading portfolio"
    >
      <div className="loader-content">
        <div className="loader-visual" ref={visualRef}>
          <InkLogo className="loader-mark" />
        </div>

        <p className="loader-percent brand-text">
          {progress}<span>%</span>
        </p>

        <div
          className="loader-track"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Loading progress"
        >
          <div className="loader-fill" style={{ width: `${progress}%` }} />
        </div>

        <p className="loader-label">Loading portfolio</p>
      </div>
    </div>
  )
}
