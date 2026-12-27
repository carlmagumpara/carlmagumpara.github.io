import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  FiChevronsLeft,
  FiChevronsRight,
  FiFolder,
  FiLayers,
  FiMail,
  FiMenu,
  FiUser,
  FiX
} from 'react-icons/fi'
import { InkLogo } from './InkLogo'
import { useLoaderDone } from './LoaderContext'
import { ThemeToggle } from './ThemeToggle'

type NavItem = { id: string; label: string }

const NAV_ICONS: Record<string, typeof FiFolder> = {
  projects: FiFolder,
  skills: FiLayers,
  about: FiUser,
  contact: FiMail
}

const COLLAPSE_KEY = 'sidebar-collapsed'

function NavIcon({ id }: { id: string }) {
  const Icon = NAV_ICONS[id] ?? FiFolder
  return <Icon className="side-nav__icon" aria-hidden="true" />
}

function BrandLink({
  brand,
  ready,
  onClick
}: {
  brand: string
  ready: boolean
  onClick?: () => void
}) {
  return (
    <a href="#top" className="site-brand" aria-label={`${brand} home`} onClick={onClick}>
      <span className={`brand-slot${ready ? ' brand-slot--ready' : ''}`} data-brand-slot>
        <InkLogo finished strokeWidth={64} className="brand-mark" />
      </span>
      <span className="site-brand__text">
        {brand}
        <span className="brand-text">.</span>
      </span>
    </a>
  )
}

/**
 * Site chrome: a collapsible fixed sidebar on desktop and a compact top bar
 * with a slide-in drawer on small screens. Wraps the page content so the
 * sidebar state can offset the layout.
 */
export function SiteHeader({
  items,
  brand,
  children
}: {
  items: NavItem[]
  brand: string
  children: ReactNode
}) {
  const loaderDone = useLoaderDone()
  const [active, setActive] = useState<string>('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLElement>(null)

  // Restore the persisted rail state after mount to keep hydration stable.
  useEffect(() => {
    try {
      if (localStorage.getItem(COLLAPSE_KEY) === 'true') setCollapsed(true)
    } catch {
      // Storage can be blocked; default to the expanded sidebar.
    }
  }, [])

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

  // Close the mobile drawer if the viewport grows into the desktop sidebar.
  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)')
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMenuOpen(false)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  // While open: lock page scroll, close on Escape, and keep Tab inside the drawer.
  useEffect(() => {
    if (!menuOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeDrawer()
        return
      }
      if (event.key !== 'Tab' || !drawerRef.current) return
      const focusable = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
      ).filter((el) => el.getClientRects().length > 0)
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    const frame = requestAnimationFrame(() => closeButtonRef.current?.focus())

    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [menuOpen])

  function closeDrawer() {
    setMenuOpen(false)
    requestAnimationFrame(() => menuButtonRef.current?.focus())
  }

  function toggleCollapsed() {
    setCollapsed((value) => {
      const next = !value
      try {
        localStorage.setItem(COLLAPSE_KEY, String(next))
      } catch {
        // Ignore storage failures; the state still applies for this visit.
      }
      return next
    })
  }

  const brandReady = loaderDone

  return (
    <div id="top" className="site-shell" data-collapsed={collapsed}>
      <span className="scroll-progress" aria-hidden="true" />

      <header className="site-topbar flex md:hidden" data-scrolled={scrolled}>
        <BrandLink brand={brand} ready={brandReady} />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            ref={menuButtonRef}
            type="button"
            className="nav-toggle flex h-10 w-10 items-center justify-center rounded-full"
            aria-expanded={menuOpen}
            aria-controls="mobile-drawer"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => (menuOpen ? closeDrawer() : setMenuOpen(true))}
          >
            {menuOpen ? <FiX aria-hidden="true" /> : <FiMenu aria-hidden="true" />}
          </button>
        </div>
      </header>

      <aside
        id="site-sidebar"
        className="site-sidebar hidden md:flex"
        data-collapsed={collapsed}
        data-scrolled={scrolled}
        aria-label="Site navigation"
      >
        <div className="site-sidebar__inner">
          <div className="site-sidebar__header">
            <BrandLink brand={brand} ready={brandReady} />
            <button
              type="button"
              className="sidebar-collapse"
              onClick={toggleCollapsed}
              aria-controls="site-sidebar"
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
              title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            >
              {collapsed ? (
                <FiChevronsRight aria-hidden="true" />
              ) : (
                <FiChevronsLeft aria-hidden="true" />
              )}
            </button>
          </div>

          <nav aria-label="Primary" className="site-sidebar__nav">
            <ul className="side-nav">
              {items.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="side-nav__link"
                    aria-current={active === item.id ? 'true' : undefined}
                    aria-label={item.label}
                    title={collapsed ? item.label : undefined}
                  >
                    <NavIcon id={item.id} />
                    <span className="side-nav__label">{item.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="site-sidebar__footer">
            <ThemeToggle compact={collapsed} />
          </div>
        </div>
      </aside>

      {menuOpen && (
        <div className="md:hidden">
          <div className="sidebar-scrim" aria-hidden="true" onClick={closeDrawer} />
          <aside
            ref={drawerRef}
            id="mobile-drawer"
            className="sidebar-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
          >
            <div className="sidebar-drawer__header">
              <BrandLink brand={brand} ready={brandReady} onClick={closeDrawer} />
              <button
                ref={closeButtonRef}
                type="button"
                className="nav-toggle flex h-10 w-10 items-center justify-center rounded-full"
                aria-label="Close menu"
                onClick={closeDrawer}
              >
                <FiX aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Primary" className="site-drawer__nav">
              <ul className="side-nav">
                {items.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      className="side-nav__link"
                      aria-current={active === item.id ? 'true' : undefined}
                      onClick={closeDrawer}
                    >
                      <NavIcon id={item.id} />
                      <span className="side-nav__label">{item.label}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="sidebar-drawer__footer">
              <ThemeToggle />
            </div>
          </aside>
        </div>
      )}

      {children}
    </div>
  )
}
