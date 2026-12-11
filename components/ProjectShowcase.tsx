import { useEffect, useRef, useState } from 'react'
import { Badges } from './Card'
import { ProjectCarousel } from './ProjectCarousel'
import { ProjectModal, type Project } from './ProjectModal'

const MAX_LINES = 3
const READ_MORE = 'Read more'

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

/** Shows every project in a two-column grid. Clicking a screenshot opens the full details. */
export function ProjectShowcase({ projects }: { projects: Project[] }) {
  const [active, setActive] = useState<{ project: Project; index: number } | null>(null)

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
      <h2 className="label-eyebrow text-label mb-4 text-xs">Projects</h2>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {projects.map((project) => (
          <article key={project.name} className="flex flex-col rounded-xl py-3">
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
            <div className="mt-auto pt-3">
              <Badges items={project.tags} />
            </div>
          </article>
        ))}
      </div>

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
