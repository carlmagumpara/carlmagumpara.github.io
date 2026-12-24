import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Badges } from './Card'
import { ProjectCarousel } from './ProjectCarousel'
import { ProjectModal, type Project } from './ProjectModal'
import { TiltCard } from './TiltCard'

const MAX_LINES = 3
const READ_MORE = 'Read more'
const ALL = 'All'
const MIN_TAG_COUNT = 2

/**
 * Description trimmed to three lines with an inline "Read more" that sits at
 * the end of the third line. The cut point is measured by word count so the
 * link stays part of the paragraph instead of floating over the text.
 */
function ProjectDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const mirrorRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const container = containerRef.current
    const mirror = mirrorRef.current
    if (!container || !mirror) return

    const measure = () => {
      const styles = window.getComputedStyle(mirror)
      const lineHeight = Number.parseFloat(styles.lineHeight)
      if (!mirror.clientWidth || !lineHeight) return

      const maxHeight = lineHeight * MAX_LINES
      const words = text.split(/\s+/).filter(Boolean)
      if (words.length === 0) return

      const fits = (count: number) => {
        mirror.textContent = `${words.slice(0, count).join(' ')}… ${READ_MORE}`
        return mirror.scrollHeight <= maxHeight
      }

      if (fits(words.length)) {
        mirror.textContent = text
        setPreview(null)
        return
      }

      let low = 0
      let high = words.length
      while (low < high) {
        const mid = Math.ceil((low + high) / 2)
        if (fits(mid)) low = mid
        else high = mid - 1
      }

      mirror.textContent = text
      setPreview(words.slice(0, low).join(' '))
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [text])

  return (
    <div ref={containerRef} className="relative mt-1">
      <p ref={mirrorRef} aria-hidden className="text-muted invisible absolute inset-x-0 top-0 text-sm">
        {text}
      </p>
      {expanded || preview === null ? (
        <p className={`text-muted text-sm ${expanded ? '' : 'line-clamp-3'}`}>{text}</p>
      ) : (
        <p className="text-muted text-sm">
          {preview}…{' '}
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-expanded={false}
            className="text-brand-start cursor-pointer font-semibold hover:underline"
          >
            {READ_MORE}
          </button>
        </p>
      )}
      {expanded && (
        <button
          type="button"
          onClick={() => setExpanded(false)}
          aria-expanded
          className="link-brand mt-1 w-fit text-xs font-semibold"
        >
          Show less
        </button>
      )}
    </div>
  )
}

/** Tags used by at least MIN_TAG_COUNT projects, most common first, so filters stay useful. */
function filterTags(projects: Project[]) {
  const counts = new Map<string, number>()
  projects.forEach((project) => project.tags.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1)))
  return [...counts.entries()]
    .filter(([, count]) => count >= MIN_TAG_COUNT)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag]) => tag)
}

function documentTop(el: HTMLElement) {
  let top = 0
  let node: HTMLElement | null = el
  while (node) {
    top += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  return top
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value))
}

/**
 * Drives the pinned project carousel. On desktop the deck sits inside a tall
 * scroll track and vertical scroll slides the card row left; each card gets
 * its own `--project-progress` for content parallax. On smaller screens (or
 * reduced motion) the cards stay a plain vertical stack with entry parallax.
 */
function useProjectDeck(deckRef: RefObject<HTMLDivElement | null>, itemsKey: unknown) {
  useEffect(() => {
    const current = deckRef.current
    if (!current) return
    const deck: HTMLDivElement = current
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const trackNode = deck.querySelector<HTMLElement>('.project-track')
    const stageNode = deck.querySelector<HTMLElement>('.project-stage')
    if (!trackNode || !stageNode) return
    const track: HTMLElement = trackNode
    const stage: HTMLElement = stageNode
    const items = Array.from(track.querySelectorAll<HTMLElement>('[data-project-item]'))
    if (items.length === 0) return

    // Keep in sync with the carousel media query in styles.css.
    const carouselQuery = window.matchMedia('(min-width: 1024px) and (min-height: 560px)')
    let tops: number[] = []
    let heights: number[] = []
    let deckTop = 0
    let pinOffset = 0
    let step = 0
    let carousel = false
    let frame = 0

    function setInert(item: HTMLElement, inert: boolean) {
      if (item.hasAttribute('inert') === inert) return
      if (inert) item.setAttribute('inert', '')
      else item.removeAttribute('inert')
    }

    function measure() {
      carousel = carouselQuery.matches
      if (carousel) {
        deck.dataset.deckMode = 'carousel'
        const trackHeight = track.offsetHeight
        const viewportH = window.innerHeight
        step = Math.max(Math.round(trackHeight * 1.15), Math.round(viewportH * 0.55))
        deck.style.setProperty('--project-step', `${step}px`)
        deck.style.setProperty('--project-stage-height', `${trackHeight}px`)
        pinOffset = Number.parseFloat(window.getComputedStyle(stage).top) || 0
        deckTop = documentTop(deck)
      } else {
        delete deck.dataset.deckMode
        track.style.transform = ''
        deck.style.removeProperty('--project-step')
        deck.style.removeProperty('--project-stage-height')
        step = 0
        pinOffset = 0
        tops = items.map((item) => documentTop(item))
        heights = items.map((item) => item.offsetHeight)
      }
    }

    function update() {
      frame = 0
      const scrollY = window.scrollY
      const viewportH = window.innerHeight

      if (carousel) {
        const count = items.length
        const raw = (scrollY - (deckTop - pinOffset)) / Math.max(step, 1)
        const position = Math.min(count - 1, Math.max(0, raw))
        track.style.transform = `translate3d(${(-position * 100).toFixed(3)}%, 0, 0)`
        const active = Math.round(position)

        items.forEach((item, index) => {
          // 0 when entering from the right, 0.5 when centered, 1 when exited left.
          const progress = clamp01((position - (index - 1)) / 2)
          item.style.setProperty('--project-progress', progress.toFixed(4))
          setInert(item, index !== active)
        })
        return
      }

      items.forEach((item, index) => {
        const top = tops[index]
        const start = top - viewportH
        const end = top + heights[index]
        const progress = clamp01((scrollY - start) / Math.max(end - start, 1))
        item.style.setProperty('--project-progress', progress.toFixed(4))
        setInert(item, false)
      })
    }

    function schedule() {
      if (frame) return
      frame = window.requestAnimationFrame(update)
    }

    function refresh() {
      if (frame) {
        window.cancelAnimationFrame(frame)
        frame = 0
      }
      measure()
      update()
    }

    const observer = new ResizeObserver(refresh)
    observer.observe(deck)
    observer.observe(track)
    items.forEach((item) => observer.observe(item))

    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', refresh)
    carouselQuery.addEventListener('change', refresh)
    refresh()

    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', refresh)
      carouselQuery.removeEventListener('change', refresh)
      delete deck.dataset.deckMode
      deck.style.removeProperty('--project-step')
      deck.style.removeProperty('--project-stage-height')
      track.style.transform = ''
      if (frame) window.cancelAnimationFrame(frame)
      items.forEach((item) => {
        item.style.removeProperty('--project-progress')
        item.removeAttribute('inert')
      })
    }
  }, [deckRef, itemsKey])
}

/** Filterable project carousel. Desktop cards pin and slide left while scrolling; smaller screens stack vertically. */
export function ProjectShowcase({ projects }: { projects: Project[] }) {
  const [active, setActive] = useState<{ project: Project; index: number } | null>(null)
  const [filter, setFilter] = useState(ALL)
  const deckRef = useRef<HTMLDivElement>(null)
  const tags = useMemo(() => filterTags(projects), [projects])
  const visible = useMemo(
    () => (filter === ALL ? projects : projects.filter((project) => project.tags.includes(filter))),
    [projects, filter]
  )

  useProjectDeck(deckRef, visible)

  if (projects.length === 0) {
    return (
      <>
        <h2 className="label-eyebrow text-label mb-4 text-xs">Projects</h2>
        <p className="text-muted text-sm">Projects coming soon — check back shortly.</p>
      </>
    )
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="label-eyebrow text-label text-xs">Projects</h2>
        <p className="text-faint text-xs" aria-live="polite">
          Showing {visible.length} of {projects.length}
        </p>
      </div>

      {tags.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filter projects by technology">
          {[ALL, ...tags].map((tag) => (
            <button
              key={tag}
              type="button"
              className="filter-chip"
              aria-pressed={filter === tag}
              onClick={() => setFilter(tag)}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      <div
        ref={deckRef}
        className="project-deck"
        style={{ '--project-count': visible.length } as CSSProperties}
      >
        <div className="project-stage">
          <div className="project-track">
            {visible.map((project) => (
              <div key={project.name} data-project-item className="project-item">
                <TiltCard className="project-card">
                  <article className="project-card__inner grid h-full gap-4 p-4 sm:p-5">
                    <div className="project-copy min-w-0">
                      <h3 className="text-base font-semibold">
                        <a
                          href={project.href}
                          target="_blank"
                          rel="noreferrer"
                          title={project.name}
                          className="link-brand block truncate"
                        >
                          {project.name} →
                        </a>
                      </h3>
                      <ProjectDescription text={project.description} />
                    </div>

                    <div className="project-media min-w-0">
                      <ProjectCarousel
                        key={project.name}
                        images={project.images}
                        name={project.name}
                        onImageClick={(imageIndex) => setActive({ project, index: imageIndex })}
                        overlay={project.links?.map((link) => (
                          <a
                            key={link.href}
                            href={link.href}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white transition hover:bg-black/80"
                          >
                            {link.label}
                          </a>
                        ))}
                      />
                    </div>

                    <div className="project-card__footer flex flex-wrap items-end justify-between gap-3">
                      <Badges items={project.tags} />
                      <button
                        type="button"
                        onClick={() => setActive({ project, index: 0 })}
                        className="link-brand shrink-0 cursor-pointer text-xs font-semibold"
                      >
                        Details
                      </button>
                    </div>
                  </article>
                </TiltCard>
              </div>
            ))}
          </div>
        </div>
      </div>

      {visible.length === 0 && <p className="text-muted mt-4 text-sm">No projects match this filter yet.</p>}

      {active && (
        <ProjectModal
          project={active.project}
          initialIndex={active.index}
          onClose={() => setActive(null)}
        />
      )}
    </div>
  )
}
