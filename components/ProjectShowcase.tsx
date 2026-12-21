import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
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

/** Filterable project grid. Each card tilts slightly on pointer hover, and "Details" opens the full dialog. */
export function ProjectShowcase({ projects }: { projects: Project[] }) {
  const [active, setActive] = useState<{ project: Project; index: number } | null>(null)
  const [filter, setFilter] = useState(ALL)
  const tags = useMemo(() => filterTags(projects), [projects])
  const visible = useMemo(
    () => (filter === ALL ? projects : projects.filter((project) => project.tags.includes(filter))),
    [projects, filter]
  )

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

      <div key={filter} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {visible.map((project, index) => (
          <TiltCard
            key={project.name}
            className="project-item"
            style={{ '--card-i': index } as CSSProperties}
          >
            <article className="flex h-full flex-col rounded-xl py-3">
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
              <ProjectCarousel
                key={project.name}
                images={project.images}
                name={project.name}
                onImageClick={(index) => setActive({ project, index })}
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
              <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-3">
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
        ))}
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
