import { useEffect, useState } from 'react'
import { FiMenu, FiX } from 'react-icons/fi'
import { InkLogo } from './InkLogo'
import { ThemeToggle } from './ThemeToggle'

type NavItem = { id: string; label: string }

/**
 * Fixed top bar. The link for the section currently in view is highlighted,
 * and on small screens the links collapse into a menu button.
 */
export function SiteHeader({ items, brand }: { items: NavItem[]; brand: string }) {
  const [active, setActive] = useState<string>('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      setScrolled(window.scrollY > 8)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  useEffect(() => {
    const sections = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null)
    if (sections.length === 0 || !('IntersectionObserver' in window)) return

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(entry.target.id)
        })
      },
      { rootMargin: '-40% 0px -55% 0px' }
    )
    sections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [items])

  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  return (
    <header className="site-header fixed top-0 left-0 right-0 z-40 border-b border-base-200" data-scrolled={scrolled}>
      <span className="scroll-progress" aria-hidden="true" />
      <nav aria-label="Primary" className="mx-auto flex h-16 max-w-5xl items-center gap-4 px-6 md:px-0">
        <a href="#top" className="flex items-center gap-2 font-bold tracking-tight" aria-label={`${brand} home`}>
          <span className="brand-slot" data-brand-slot>
            <InkLogo finished strokeWidth={64} className="brand-mark" />
          </span>
          {brand}
          <span className="brand-text">.</span>
        </a>

        <ul className="ml-auto hidden items-center gap-1 md:flex">
          {items.map((item) => (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                className="nav-link"
                aria-current={active === item.id ? 'true' : undefined}
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="ml-auto md:ml-2">
          <ThemeToggle />
        </div>

        <button
          type="button"
          className="nav-toggle flex h-10 w-10 items-center justify-center rounded-full md:hidden"
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <FiX aria-hidden="true" /> : <FiMenu aria-hidden="true" />}
        </button>
      </nav>

      {menuOpen && (
        <ul id="mobile-menu" className="mobile-menu md:hidden">
          {items.map((item) => (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                className="mobile-menu__link"
                aria-current={active === item.id ? 'true' : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </header>
  )
}
