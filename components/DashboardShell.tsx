import type { ReactNode } from 'react'
import { FaChartLine, FaCommentDots, FaSignOutAlt } from 'react-icons/fa'
import { cn } from '../lib/cn'

export type DashboardSection = 'dashboard' | 'chat'

type NavItem = {
  key: DashboardSection
  label: string
  href: string
  hint: string
  Icon: typeof FaChartLine
}

const NAV_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    href: '/dashboard',
    hint: 'Site analytics',
    Icon: FaChartLine
  },
  {
    key: 'chat',
    label: 'Chat Inbox',
    href: '/dashboard/chat',
    hint: 'Visitor messages',
    Icon: FaCommentDots
  }
]

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <img
        src="/avatar.jpg"
        alt=""
        width={36}
        height={36}
        className="h-9 w-9 rounded-xl object-cover ring-2 ring-brand-start/20"
      />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">Carl Anthony</p>
        <p className="label-eyebrow text-faint text-[10px]">Admin console</p>
      </div>
    </div>
  )
}

function NavLink({
  item,
  active,
  onNavigate
}: {
  item: NavItem
  active: boolean
  onNavigate?: () => void
}) {
  return (
    <a
      href={item.href}
      aria-current={active ? 'page' : undefined}
      onClick={onNavigate}
      className={cn(
        'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors',
        active
          ? 'bg-brand-start/10 text-brand-start'
          : 'text-muted hover:bg-base-200 hover:text-base-content'
      )}
    >
      <item.Icon
        size={16}
        className={cn('shrink-0 transition-colors', active ? 'text-brand-start' : 'text-faint group-hover:text-base-content')}
        aria-hidden="true"
      />
      <span className="min-w-0 grow truncate">{item.label}</span>
      <span
        className={cn(
          'h-1.5 w-1.5 shrink-0 rounded-full transition-opacity',
          active ? 'bg-brand-start opacity-100' : 'opacity-0'
        )}
        aria-hidden="true"
      />
    </a>
  )
}

/**
 * Admin chrome for the private pages. Renders a fixed left navigation on
 * desktop and a compact top navigation on mobile, so analytics and the inbox
 * share one consistent shell.
 */
export function DashboardShell({
  section,
  username,
  title,
  description,
  onLogout,
  children
}: {
  section: DashboardSection
  username: string
  title: string
  description: string
  onLogout: () => void
  children: ReactNode
}) {
  return (
    <div className="min-h-screen md:flex">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-black/5 bg-base-100 px-4 py-6 md:flex dark:border-white/10">
        <a href="/" className="px-2" aria-label="Back to the public site">
          <Brand />
        </a>

        <nav className="mt-8 flex-1" aria-label="Admin navigation">
          <p className="label-eyebrow text-faint px-3 text-[10px]">Menu</p>
          <ul className="mt-2 space-y-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.key}>
                <NavLink item={item} active={section === item.key} />
              </li>
            ))}
          </ul>
        </nav>

        <div className="border-t border-black/5 pt-4 dark:border-white/10">
          <p className="text-muted px-3 text-xs">
            Signed in as <span className="text-base-content font-semibold">{username}</span>
          </p>
          <button
            type="button"
            onClick={onLogout}
            className="mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted transition-colors hover:bg-red-500/10 hover:text-red-500"
          >
            <FaSignOutAlt size={15} className="shrink-0" aria-hidden="true" />
            Logout
          </button>
          <a
            href="/"
            className="text-faint mt-2 block px-3 text-xs transition-colors hover:text-base-content"
          >
            ← Back to site
          </a>
        </div>
      </aside>

      {/* Mobile shell */}
      <div className="border-b border-black/5 bg-base-100 md:hidden dark:border-white/10">
        <div className="flex items-center justify-between gap-3 px-4 py-3 pr-16">
          <a href="/" aria-label="Back to the public site">
            <Brand />
          </a>
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-muted transition-colors hover:bg-red-500/10 hover:text-red-500"
          >
            <FaSignOutAlt size={14} aria-hidden="true" />
            Logout
          </button>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2" aria-label="Admin navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.key}
              href={item.href}
              aria-current={section === item.key ? 'page' : undefined}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors',
                section === item.key
                  ? 'bg-brand-start/10 text-brand-start'
                  : 'text-muted hover:bg-base-200 hover:text-base-content'
              )}
            >
              <item.Icon size={13} aria-hidden="true" />
              {item.label}
            </a>
          ))}
        </nav>
      </div>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col md:pl-64">
        <main className="mx-auto flex w-full max-w-6xl grow flex-col px-4 py-6 sm:px-6 md:py-8 lg:px-8">
          <header className="mb-6 md:pr-16">
            <p className="label-eyebrow text-label text-[11px]">Admin</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{title}</h1>
            <p className="text-muted mt-1 text-sm">{description}</p>
          </header>
          {children}
        </main>

        <footer className="text-muted px-4 pb-6 text-center text-xs">
          Designed &amp; built by Carl Anthony Magumpara · © {new Date().getFullYear()}
        </footer>
      </div>
    </div>
  )
}
