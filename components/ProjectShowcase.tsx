import { useState } from 'react'
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi'
import { Badges } from './Card'
import { ProjectCarousel } from './ProjectCarousel'

type ProjectLink = { label: string; href: string }

type Project = {
  name: string
  description: string
  href: string
  tags: string[]
  images: string[]
  links?: ProjectLink[]
}

/** Shows one project at a time with prev/next controls and dots. */
export function ProjectShowcase({ projects }: { projects: Project[] }) {
  const [index, setIndex] = useState(0)
  const count = projects.length

  if (count === 0) {
    return (
      <>
        <h2 className="label-eyebrow text-label mb-4 text-xs">Projects</h2>
        <p className="text-muted text-sm">Projects coming soon — check back shortly.</p>
      </>
    )
  }

  const project = projects[index]

  function goTo(next: number) {
    setIndex((next + count) % count)
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="label-eyebrow text-label text-xs">Projects</h2>
        {count > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => goTo(index - 1)}
              aria-label="Previous project"
              className="bg-base-200 hover:bg-base-200/70 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors"
            >
              <FiChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-faint min-w-10 text-center text-xs tabular-nums">
              {index + 1} / {count}
            </span>
            <button
              type="button"
              onClick={() => goTo(index + 1)}
              aria-label="Next project"
              className="bg-base-200 hover:bg-base-200/70 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors"
            >
              <FiChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <div aria-live="polite" aria-atomic="true">
        <article className="flex flex-col rounded-xl border border-base-200 p-4">
          <h3 className="text-base font-semibold">
            <a href={project.href} target="_blank" rel="noreferrer" className="link-brand">
              {project.name} →
            </a>
          </h3>
          <p className="text-muted mt-1 text-sm">{project.description}</p>
          {project.links && project.links.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {project.links.map((link) => (
                <a key={link.href} href={link.href} target="_blank" rel="noreferrer" className="link-brand">
                  {link.label} ↗
                </a>
              ))}
            </div>
          )}
          <ProjectCarousel key={project.name} images={project.images} name={project.name} />
          <div className="mt-auto pt-3">
            <Badges items={project.tags} />
          </div>
        </article>
      </div>

      {count > 1 && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {projects.map((item, position) => (
            <button
              key={item.name}
              type="button"
              onClick={() => goTo(position)}
              aria-label={`Show ${item.name}`}
              aria-current={position === index}
              className={`h-2 cursor-pointer rounded-full transition-all ${
                position === index ? 'bg-brand-start w-5' : 'bg-base-content/25 w-2 hover:bg-base-content/50'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  )
}
