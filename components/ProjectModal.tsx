import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FiChevronLeft, FiChevronRight, FiExternalLink, FiX } from 'react-icons/fi'
import { Badges } from './Card'

export type ProjectLink = { label: string; href: string }

export type Project = {
  name: string
  description: string
  href: string
  tags: string[]
  images: string[]
  links?: ProjectLink[]
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Full project dialog: large uncropped screenshots plus the complete details. */
export function ProjectModal({
  project,
  initialIndex = 0,
  onClose
}: {
  project: Project
  initialIndex?: number
  onClose: () => void
}) {
  const count = project.images.length
  const [index, setIndex] = useState(() => Math.min(Math.max(initialIndex, 0), Math.max(count - 1, 0)))
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  const titleId = `project-modal-title-${project.name.replace(/\W+/g, '-').toLowerCase()}`

  onCloseRef.current = onClose

  const goTo = useCallback(
    (next: number) => {
      if (count === 0) return
      setIndex((next + count) % count)
    },
    [count]
  )

  // Lock page scrolling, move focus into the dialog, and restore it on close.
  useEffect(() => {
    const body = document.body
    const root = document.documentElement
    const previousOverflow = body.style.overflow
    const previousRootOverflow = root.style.overflow
    const previousPadding = body.style.paddingRight
    const previouslyFocused = document.activeElement as HTMLElement | null
    const scrollbar = window.innerWidth - root.clientWidth

    // Lock both the root and body: html has overflow-x hidden, so hiding only
    // the body does not stop the page from scrolling in every browser.
    root.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`
    closeRef.current?.focus()

    return () => {
      root.style.overflow = previousRootOverflow
      body.style.overflow = previousOverflow
      body.style.paddingRight = previousPadding
      previouslyFocused?.focus?.()
    }
  }, [])

  // Keyboard controls: Escape closes, arrows move through screenshots, Tab stays inside.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }

      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        const target = event.target as HTMLElement | null
        if (target?.closest('input, textarea, select')) return
        event.preventDefault()
        setIndex((current) => {
          if (count === 0) return current
          const next = event.key === 'ArrowLeft' ? current - 1 : current + 1
          return (next + count) % count
        })
        return
      }

      if (event.key !== 'Tab') return

      const panel = panelRef.current
      if (!panel) return
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (focusable.length === 0) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement

      if (event.shiftKey && (active === first || !panel.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [count])

  if (typeof document === 'undefined') return null

  const image = project.images[index]

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div
        className="project-modal-backdrop absolute inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="project-modal-panel bg-base-100 relative flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-base-200 shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-base-200 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate text-base font-semibold sm:text-lg">
              {project.name}
            </h2>
            {project.tags.length > 0 && (
              <p className="text-faint mt-0.5 truncate text-xs">{project.tags.join(' · ')}</p>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close project details"
            className="bg-base-200 text-base-content flex shrink-0 cursor-pointer items-center justify-center rounded-full p-2 transition hover:bg-black/10 dark:hover:bg-white/10"
          >
            <FiX className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {count > 0 && (
            <div className="relative flex h-[38vh] items-center justify-center bg-black/90 sm:h-[52vh]">
              <img
                key={image}
                src={image}
                alt={`${project.name} screenshot ${index + 1} of ${count}`}
                className="max-h-full max-w-full object-contain"
              />

              {count > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => goTo(index - 1)}
                    aria-label={`Previous ${project.name} screenshot`}
                    className="absolute top-1/2 left-2 flex -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/60 p-2 text-white transition hover:bg-black/85"
                  >
                    <FiChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => goTo(index + 1)}
                    aria-label={`Next ${project.name} screenshot`}
                    className="absolute top-1/2 right-2 flex -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/60 p-2 text-white transition hover:bg-black/85"
                  >
                    <FiChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}

              <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">
                {index + 1} / {count}
              </span>
              <a
                href={image}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${project.name} screenshot ${index + 1} in a new tab`}
                className="absolute right-2 bottom-2 flex items-center gap-1.5 rounded bg-black/60 px-2 py-1 text-xs text-white transition hover:bg-black/85"
              >
                <FiExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Full size
              </a>
            </div>
          )}

          {count > 1 && (
            <div className="border-b border-base-200 p-2">
              <ul className="flex gap-2 overflow-x-auto pb-1">
                {project.images.map((thumb, position) => (
                  <li key={thumb} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => goTo(position)}
                      aria-label={`Show ${project.name} screenshot ${position + 1}`}
                      aria-current={position === index}
                      className={`block cursor-pointer overflow-hidden rounded-md border-2 transition ${
                        position === index
                          ? 'border-brand-start'
                          : 'border-transparent opacity-60 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={thumb}
                        alt=""
                        loading="lazy"
                        className="h-14 w-20 object-cover sm:h-16 sm:w-24"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-4 px-4 py-4 sm:px-5">
            <p className="text-muted text-sm leading-relaxed">{project.description}</p>

            {project.tags.length > 0 && <Badges items={project.tags} />}

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={project.href}
                target="_blank"
                rel="noreferrer"
                className="link-brand text-sm font-semibold"
              >
                Visit project →
              </a>
              {project.links?.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="border-base-content/20 hover:bg-base-200 rounded-full border px-3 py-1 text-xs font-medium transition"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
