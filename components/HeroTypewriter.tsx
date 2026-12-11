import { useEffect, useState } from 'react'
import { useLoaderDone } from './LoaderContext'

const TYPE_MS = 65
const DELETE_MS = 30
const HOLD_MS = 1800
const NEXT_DELAY_MS = 350

type Phase = 'idle' | 'typing' | 'holding' | 'deleting'

/**
 * Cycles through a list of lines with a typewriter effect. The first line is
 * rendered in full during SSR, visitors who prefer reduced motion get a static
 * first line, and the sequence only starts once the splash loader is gone.
 */
export function HeroTypewriter({ lines }: { lines: readonly string[] }) {
  const loaderDone = useLoaderDone()
  const [index, setIndex] = useState(0)
  const [typed, setTyped] = useState(() => lines[0] ?? '')
  const [phase, setPhase] = useState<Phase>('idle')

  // Start from an empty line once the splash has fully exited.
  useEffect(() => {
    if (!loaderDone || lines.length === 0) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setIndex(0)
    setTyped('')
    setPhase('typing')
  }, [loaderDone, lines])

  useEffect(() => {
    if (phase === 'idle' || lines.length === 0) return

    const target = lines[index] ?? ''

    if (phase === 'typing' && typed.length >= target.length) {
      setPhase('holding')
      return
    }

    if (phase === 'deleting' && typed.length === 0) {
      setIndex((index + 1) % lines.length)
      setPhase('typing')
      return
    }

    const delay = phase === 'holding' ? HOLD_MS : phase === 'deleting' ? DELETE_MS : TYPE_MS
    const timer = window.setTimeout(() => {
      if (phase === 'typing') setTyped(target.slice(0, typed.length + 1))
      else if (phase === 'holding') setPhase('deleting')
      else setTyped(typed.slice(0, -1))
    }, phase === 'typing' && typed.length === 0 ? NEXT_DELAY_MS : delay)

    return () => window.clearTimeout(timer)
  }, [phase, typed, index, lines])

  return (
    <>
      <span className="sr-only">{lines.length > 0 ? lines.join(', ') : ''}</span>
      <span aria-hidden="true">
        {typed}
        {phase !== 'idle' && <span className="hero-caret" />}
      </span>
    </>
  )
}
