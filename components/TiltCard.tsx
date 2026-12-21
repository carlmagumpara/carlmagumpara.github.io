import { useRef } from 'react'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'

const MAX_TILT = 4

/**
 * Subtle 3D tilt that follows the pointer. Only applies to fine pointers with
 * motion allowed; touch and reduced-motion visitors get a flat card.
 */
export function TiltCard({
  children,
  className = '',
  style
}: {
  children: ReactNode
  className?: string
  style?: CSSProperties
}) {
  const ref = useRef<HTMLDivElement>(null)

  function canTilt() {
    return (
      window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const el = ref.current
    if (!el || !canTilt()) return
    const rect = el.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width - 0.5
    const py = (event.clientY - rect.top) / rect.height - 0.5
    el.style.transform = `perspective(900px) rotateX(${(-py * MAX_TILT).toFixed(2)}deg) rotateY(${(px * MAX_TILT).toFixed(2)}deg)`
  }

  function reset() {
    if (ref.current) ref.current.style.transform = ''
  }

  return (
    <div
      ref={ref}
      className={`tilt ${className}`}
      style={style}
      onPointerMove={onPointerMove}
      onPointerLeave={reset}
    >
      {children}
    </div>
  )
}
