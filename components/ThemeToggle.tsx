import { useEffect, useRef, useState } from 'react'
import { FiCheck, FiChevronDown, FiMonitor, FiMoon, FiSun } from 'react-icons/fi'
import { THEME_CHANGE_EVENT } from './ZoomEffects'

export type ThemeMode = 'light' | 'dark' | 'system'

const OPTIONS: { value: ThemeMode; label: string; Icon: typeof FiSun }[] = [
  { value: 'light', label: 'Light', Icon: FiSun },
  { value: 'dark', label: 'Dark', Icon: FiMoon },
  { value: 'system', label: 'System', Icon: FiMonitor }
]

function readMode(): ThemeMode {
  try {
    const saved = localStorage.getItem('theme')
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved
  } catch {
    // Storage can be blocked (e.g. private mode); fall back to system.
  }
  return 'system'
}

function resolveDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true
  if (mode === 'light') return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  // Start from the system default on both server and client so hydration stays
  // stable; the inline head script has already applied the real theme before
  // first paint, and this effect syncs the control right after mount.
  const [mode, setMode] = useState<ThemeMode>('system')
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMode(readMode())
  }, [])

  // Follow OS theme changes while "System" is selected.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      if (mode !== 'system') return
      const isDark = media.matches
      document.documentElement.classList.toggle('dark', isDark)
      window.dispatchEvent(
        new CustomEvent(THEME_CHANGE_EVENT, { detail: isDark ? 'dark' : 'light' })
      )
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [mode])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function select(next: ThemeMode) {
    setOpen(false)
    if (next === mode) return
    setMode(next)
    try {
      localStorage.setItem('theme', next)
    } catch {
      // Storage can be blocked (e.g. private mode); the theme still applies
      // for the rest of this visit.
    }
    const isDark = resolveDark(next)
    document.documentElement.classList.toggle('dark', isDark)
    window.dispatchEvent(
      new CustomEvent(THEME_CHANGE_EVENT, { detail: isDark ? 'dark' : 'light' })
    )
  }

  const current = OPTIONS.find((option) => option.value === mode) ?? OPTIONS[2]
  const CurrentIcon = current.Icon

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        className={`theme-toggle cursor-pointer${compact ? ' theme-toggle--compact' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Theme: ${current.label}`}
        title={`Theme: ${current.label}`}
        onClick={() => setOpen((value) => !value)}
      >
        <CurrentIcon className="h-4 w-4" aria-hidden="true" />
        {!compact && (
          <>
            <span>{current.label}</span>
            <FiChevronDown
              className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </>
        )}
      </button>

      {open && (
        <ul className="theme-menu" role="menu" aria-label="Theme">
          {OPTIONS.map(({ value, label, Icon }) => (
            <li key={value} role="none">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={mode === value}
                className="theme-menu__item"
                onClick={() => select(value)}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
                {mode === value && (
                  <FiCheck className="theme-menu__check h-4 w-4 shrink-0" aria-hidden="true" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
