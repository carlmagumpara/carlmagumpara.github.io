import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { motion, useMotionValue, useTransform, type MotionValue } from 'framer-motion'
import { ArrowUpRight, Images } from 'lucide-react'
import { CardStack, type CardStackItem } from './ui/card-stack'
import { ProjectModal, type Project } from './ProjectModal'

const PIN_MEDIA = '(min-width: 1024px) and (min-height: 600px)'

// useLayoutEffect on the client (so the pinned runway is measured before
// paint), useEffect during SSR to avoid React's server warning.
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

type StackProject = CardStackItem & { project: Project }
type ScrollMetrics = { top: number; pinTop: number; distance: number; count: number }

/** Measures the container so the fan deck shrinks gracefully on small screens. */
function useContainerWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const update = () => setWidth(node.clientWidth)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return [ref, width] as const
}

/** Desktop-sized viewport with motion allowed can pin the deck to the scroll. */
function useCanPin() {
  const [canPin, setCanPin] = useState(false)

  useEffect(() => {
    const sizeQuery = window.matchMedia(PIN_MEDIA)
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setCanPin(sizeQuery.matches && !motionQuery.matches)
    update()
    sizeQuery.addEventListener('change', update)
    motionQuery.addEventListener('change', update)
    return () => {
      sizeQuery.removeEventListener('change', update)
      motionQuery.removeEventListener('change', update)
    }
  }, [])

  return canPin
}

function StackCard({
  project,
  active,
  offset,
  onDetails
}: {
  project: Project
  active: boolean
  offset: number | MotionValue<number>
  onDetails: () => void
}) {
  const image = project.images[0]
  const extraShots = Math.max(0, project.images.length - 1)
  // Shift the screenshot opposite to the card's travel for a parallax layer.
  // In scroll mode `offset` is a motion value, so this updates without renders.
  const staticOffset = useMotionValue(typeof offset === 'number' ? offset : 0)
  useEffect(() => {
    if (typeof offset === 'number') staticOffset.set(offset)
  }, [offset, staticOffset])
  const offsetSource = typeof offset === 'number' ? staticOffset : offset
  const imageTransform = useTransform(offsetSource, (value) => {
    const parallax = Math.max(-16, Math.min(16, -value * 8))
    return `translate3d(${parallax.toFixed(2)}px, 0, 0) scale(1.08)`
  })

  return (
    <div className="relative h-full w-full bg-base-200 text-left">
      {image ? (
        <motion.img
          src={image}
          alt={`${project.name} screenshot`}
          className="pointer-events-none h-full w-full object-cover object-top"
          style={{ transform: imageTransform }}
          draggable={false}
          loading="eager"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-sm text-muted">No image</div>
      )}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/5" />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-4">
        <span className="rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur-sm">
          {project.tags[0] ?? 'Project'}
        </span>
        {extraShots > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-1 text-[11px] font-medium text-white/80 backdrop-blur-sm">
            <Images className="h-3 w-3" aria-hidden="true" />
            {extraShots + 1}
          </span>
        ) : null}
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-5">
        <h3 className="text-lg font-semibold text-white">{project.name}</h3>
        <p className="mt-1 line-clamp-2 text-sm text-white/80">{project.description}</p>

        {active ? (
          <div className="pointer-events-auto mt-3 flex flex-wrap items-center gap-2">
            <a
              href={project.href}
              target="_blank"
              rel="noreferrer"
              onClick={(event) => event.stopPropagation()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-black transition hover:bg-white/85"
            >
              Visit project
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                onDetails()
              }}
              className="inline-flex cursor-pointer items-center rounded-full border border-white/30 bg-black/30 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-black/50"
            >
              Details
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** The projects section rendered as a draggable, fanned-out card stack. */
export function ProjectStack({ projects }: { projects: Project[] }) {
  const [activeModal, setActiveModal] = useState<Project | null>(null)
  const [containerRef, width] = useContainerWidth()
  const canPin = useCanPin()
  const runwayRef = useRef<HTMLDivElement>(null)
  const pinRef = useRef<HTMLDivElement>(null)
  const metricsRef = useRef<ScrollMetrics | null>(null)
  // Scroll drives card transforms through a motion value, not React state.
  const scrollProgress = useMotionValue(0)

  const items = useMemo<StackProject[]>(
    () =>
      projects.map((project) => ({
        id: project.name,
        title: project.name,
        description: project.description,
        imageSrc: project.images[0],
        href: project.href,
        tag: project.tags[0],
        project
      })),
    [projects],
  )

  const pinned = canPin && projects.length > 1

  // While pinned, vertical scroll across the tall runway drives the fan deck
  // from card to card. The stage stays sticky (centered in the viewport) until
  // the last visible project is reached, then releases to the next section.
  useIsomorphicLayoutEffect(() => {
    const runway = runwayRef.current
    const pin = pinRef.current

    if (!pinned || !runway || !pin) {
      scrollProgress.set(0)
      metricsRef.current = null
      if (runway) {
        runway.style.height = ''
        runway.style.removeProperty('--project-pin-top')
      }
      return
    }

    const count = projects.length
    let frame = 0
    let snapTimer = 0
    let snapEndTimer = 0
    let snapping = false

    const readProgress = () => {
      const metrics = metricsRef.current
      if (!metrics) return
      const raw = (window.scrollY - (metrics.top - metrics.pinTop)) / metrics.distance
      const clamped = Math.min(1, Math.max(0, raw))
      scrollProgress.set(clamped * (metrics.count - 1))
    }

    const scrollTopForIndex = (index: number, metrics: ScrollMetrics) => {
      const bounded = Math.min(metrics.count - 1, Math.max(0, index))
      return metrics.top - metrics.pinTop + (bounded / Math.max(1, metrics.count - 1)) * metrics.distance
    }

    const endSnap = () => {
      snapping = false
      window.clearTimeout(snapEndTimer)
      snapEndTimer = 0
    }

    const cancelSnap = () => {
      if (!snapping) return
      endSnap()
      window.clearTimeout(snapTimer)
    }

    const snapToNearest = () => {
      const metrics = metricsRef.current
      if (!metrics) return
      const raw = (window.scrollY - (metrics.top - metrics.pinTop)) / metrics.distance
      // Only snap while the deck is pinned; let the page continue freely
      // before the runway starts and after it releases.
      if (raw < 0 || raw > 1) return
      const index = Math.round(Math.min(1, Math.max(0, raw)) * (metrics.count - 1))
      const targetY = scrollTopForIndex(index, metrics)
      if (Math.abs(window.scrollY - targetY) < 1) return
      snapping = true
      window.scrollTo({ top: targetY, behavior: 'smooth' })
      window.clearTimeout(snapEndTimer)
      // Fallback for browsers that do not emit scrollend.
      snapEndTimer = window.setTimeout(endSnap, 700)
    }

    const measure = () => {
      const viewportH = window.innerHeight
      const step = Math.max(Math.round(viewportH * 0.65), 420)
      const height = viewportH + (count - 1) * step
      runway.style.height = `${height}px`
      const pinHeight = pin.offsetHeight
      const pinTop = Math.max(8, Math.round((viewportH - pinHeight) / 2))
      runway.style.setProperty('--project-pin-top', `${pinTop}px`)
      metricsRef.current = {
        // Cache document coordinates so scroll frames never read layout.
        top: runway.getBoundingClientRect().top + window.scrollY,
        pinTop,
        distance: Math.max(1, height - pinHeight),
        count,
      }
      readProgress()
    }

    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        readProgress()
      })
    }

    const onScroll = () => {
      schedule()
      if (snapping) return
      window.clearTimeout(snapTimer)
      snapTimer = window.setTimeout(snapToNearest, 140)
    }

    const onScrollEnd = () => {
      if (snapping) endSnap()
    }

    const refresh = () => {
      if (frame) {
        cancelAnimationFrame(frame)
        frame = 0
      }
      measure()
    }

    measure()

    const observer = new ResizeObserver(refresh)
    observer.observe(pin)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('scrollend', onScrollEnd)
    window.addEventListener('resize', refresh)
    // A user gesture interrupts an in-flight snap; clear the lock so the next
    // scroll stop can snap again.
    window.addEventListener('wheel', cancelSnap, { passive: true })
    window.addEventListener('touchstart', cancelSnap, { passive: true })
    window.addEventListener('keydown', cancelSnap)

    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('scrollend', onScrollEnd)
      window.removeEventListener('resize', refresh)
      window.removeEventListener('wheel', cancelSnap)
      window.removeEventListener('touchstart', cancelSnap)
      window.removeEventListener('keydown', cancelSnap)
      window.clearTimeout(snapTimer)
      window.clearTimeout(snapEndTimer)
      if (frame) cancelAnimationFrame(frame)
      metricsRef.current = null
      runway.style.height = ''
      runway.style.removeProperty('--project-pin-top')
    }
  }, [pinned, projects.length, scrollProgress])

  function seek(index: number) {
    if (!pinned) return
    const metrics = metricsRef.current
    if (!metrics) return
    const bounded = Math.min(metrics.count - 1, Math.max(0, index))
    const top =
      metrics.top - metrics.pinTop + (bounded / Math.max(1, metrics.count - 1)) * metrics.distance
    window.scrollTo({ top, behavior: 'smooth' })
  }

  if (projects.length === 0) {
    return (
      <>
        <h2 className="label-eyebrow text-label mb-4 text-base">Projects</h2>
        <p className="text-muted text-sm">Projects coming soon — check back shortly.</p>
      </>
    )
  }

  const compact = width > 0 && width < 560
  const cardWidth = width > 0 ? Math.round(Math.min(520, Math.max(240, width * (compact ? 0.78 : 0.62)))) : 520
  const cardHeight = Math.round(Math.min(340, Math.max(200, cardWidth * 0.62)))

  return (
    <div
      ref={runwayRef}
      className={`project-runway${pinned ? ' is-pinned' : ''}`}
    >
      <div ref={pinRef} className="project-pin">
        <div className="mb-0 flex flex-wrap items-center justify-between gap-3 sm:mb-4">
          <h2 className="label-eyebrow text-label text-base">Projects</h2>
        </div>

        <div ref={containerRef} className="w-full">
          <CardStack
            items={items}
            initialIndex={0}
            maxVisible={7}
            cardWidth={cardWidth}
            cardHeight={cardHeight}
            stageHeight={compact ? cardHeight + 60 : undefined}
            overlap={compact ? 0.42 : 0.32}
            spreadDeg={compact ? 44 : 58}
            depthPx={compact ? 90 : 140}
            autoAdvance={!pinned}
            loop={!pinned}
            activeScale={1.16}
            inactiveScale={0.9}
            progress={pinned ? scrollProgress : undefined}
            onSeek={pinned ? seek : undefined}
            intervalMs={4200}
            pauseOnHover
            showDots
            renderCard={(item, { active, offset }) => (
              <StackCard
                project={item.project}
                active={active}
                offset={offset}
                onDetails={() => setActiveModal(item.project)}
              />
            )}
          />
        </div>
      </div>

      {activeModal && (
        <ProjectModal project={activeModal} initialIndex={0} onClose={() => setActiveModal(null)} />
      )}
    </div>
  )
}
