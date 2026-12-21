import { useId, type CSSProperties } from 'react'

type InkStroke = {
  /** SVG path data, drawn on a 1024 x 1024 canvas. */
  d: string
  /** Milliseconds to wait before the pen starts this stroke. */
  delay: number
  /** Milliseconds the pen takes to finish this stroke. */
  duration: number
  /** Sharp frame corners read better with a mitre join. */
  mitre?: boolean
}

// The strokes are ordered the way a hand would ink the monogram: frame, then
// the C's crossbar curls into the bowl, the A, the circle, and finally the M.
const STROKES: InkStroke[] = [
  { d: 'M180.5 186.5H839.5V839.5H180.5Z', delay: 150, duration: 700, mitre: true },
  { d: 'M560 400H300C264 400 238 442 234 500C230 558 260 610 318 624C360 634 400 620 425 592', delay: 600, duration: 780 },
  { d: 'M385 492L489 250L597 494', delay: 1020, duration: 540 },
  { d: 'M602 505L648 612', delay: 1500, duration: 260 },
  { d: 'M615 392.5A109.5 109.5 0 1 1 615 611.5A109.5 109.5 0 1 1 615 392.5', delay: 1220, duration: 600 },
  { d: 'M555 555V778', delay: 1580, duration: 300 },
  { d: 'M555 555L667 748L778 555V778', delay: 1700, duration: 700 },
]

type InkLogoProps = {
  className?: string
  /** Set to expose an accessible name; omit to render purely decorative ink. */
  title?: string
  /** Render the finished monogram at once, without the draw-in. */
  finished?: boolean
  strokeWidth?: number
}

export function InkLogo({ className, title, finished = false, strokeWidth = 20 }: InkLogoProps) {
  // useId() returns React ids such as ":r0:", which are not valid in url(#...).
  const filterId = `ink-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

  const timing = (stroke: InkStroke) =>
    ({
      '--ink-delay': `${stroke.delay}ms`,
      '--ink-dur': `${stroke.duration}ms`,
    }) as CSSProperties

  return (
    <svg
      className={className}
      viewBox="0 0 1024 1024"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      shapeRendering="geometricPrecision"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}

      <defs>
        <filter id={`${filterId}-blur`} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <filter id={`${filterId}-rough`} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.6" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>

      {/* A faint, bleeded copy underneath makes the fresh ink feel wet. */}
      {!finished && (
        <g className="ink-bleed" filter={`url(#${filterId}-blur)`} aria-hidden="true">
          {STROKES.map((stroke) => (
            <path
              key={`bleed-${stroke.d}`}
              className={`ink-bleed-line${stroke.mitre ? ' ink-frame' : ''}`}
              d={stroke.d}
              pathLength={1}
              style={timing(stroke)}
            />
          ))}
        </g>
      )}

      <g className="ink-lines" filter={`url(#${filterId}-rough)`}>
        {STROKES.map((stroke) => (
          <path
            key={stroke.d}
            className={`ink-line${stroke.mitre ? ' ink-frame' : ''}${finished ? ' ink-done' : ''}`}
            d={stroke.d}
            pathLength={1}
            style={finished ? undefined : timing(stroke)}
          />
        ))}
      </g>
    </svg>
  )
}
