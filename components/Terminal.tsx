import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLoaderDone } from './LoaderContext'
import type { TerminalCommand, TerminalLine } from './TerminalCommands'

const AGENT = 'Build'
const PATH = '~/portfolio'
const DEMO_COMMAND = '/whoami'
const HISTORY_LIMIT = 50
const TYPE_MIN_MS = 30
const TYPE_JITTER_MS = 40
const LINE_MS = 60

type Turn = {
  id: number
  input: string
  lines: TerminalLine[]
  error: boolean
  shown: number
}

/**
 * Interactive session in the style of a coding agent. A `/` opens the command
 * palette, Enter runs a command, and the arrow keys browse history. The first
 * command is typed out automatically once the terminal scrolls into view.
 */
export function Terminal({ commands }: { commands: TerminalCommand[] }) {
  const loaderDone = useLoaderDone()
  const rootRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const nextId = useRef(0)
  const [inView, setInView] = useState(false)
  const [demoDone, setDemoDone] = useState(false)
  const [draft, setDraft] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [history, setHistory] = useState<string[]>([])
  const [historyIndex, setHistoryIndex] = useState<number | null>(null)
  const [paletteIndex, setPaletteIndex] = useState(0)

  const query = draft.startsWith('/') ? draft.slice(1).toLowerCase() : null
  const matches = query === null ? [] : commands.filter((command) => command.name.startsWith(query))
  const paletteOpen = matches.length > 0
  const selected = Math.min(paletteIndex, Math.max(matches.length - 1, 0))

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    if (!('IntersectionObserver' in window)) {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true)
          observer.disconnect()
        }
      },
      { threshold: 0.3 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!inView || !loaderDone || demoDone) return

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDemoDone(true)
      submit(DEMO_COMMAND)
      return
    }

    let index = 0
    let timer = 0
    const typeNext = () => {
      index += 1
      setDraft(DEMO_COMMAND.slice(0, index))
      if (index < DEMO_COMMAND.length) {
        timer = window.setTimeout(typeNext, TYPE_MIN_MS + Math.random() * TYPE_JITTER_MS)
      } else {
        timer = window.setTimeout(() => {
          setDemoDone(true)
          submit(DEMO_COMMAND)
        }, 250)
      }
    }

    timer = window.setTimeout(typeNext, 300)
    return () => window.clearTimeout(timer)
  }, [inView, loaderDone, demoDone])

  // Reveal the newest turn one line at a time.
  useEffect(() => {
    const last = turns[turns.length - 1]
    if (!last || last.shown >= last.lines.length) return
    const timer = window.setTimeout(() => {
      setTurns((prev) => prev.map((turn) => (turn.id === last.id ? { ...turn, shown: turn.shown + 1 } : turn)))
    }, LINE_MS)
    return () => window.clearTimeout(timer)
  }, [turns])

  // Keep the newest output in view as it streams in.
  useEffect(() => {
    const body = bodyRef.current
    if (body) body.scrollTop = body.scrollHeight
  }, [turns])

  function submit(raw: string) {
    const text = raw.trim()
    if (!text) return

    const name = text.replace(/^\//, '').trim().toLowerCase()
    const command = commands.find((item) => item.name === name)
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const lines: TerminalLine[] = command
      ? command.lines
      : [{ text: `command not found: ${text}. Try ${commands.map((item) => `/${item.name}`).join(', ')}.` }]
    const id = nextId.current++

    setTurns((prev) => [
      ...prev.map((turn) => ({ ...turn, shown: turn.lines.length })),
      { id, input: text, lines, error: !command, shown: reduceMotion ? lines.length : 0 }
    ])
    setHistory((prev) => [text, ...prev.filter((item) => item !== text)].slice(0, HISTORY_LIMIT))
    setHistoryIndex(null)
    setPaletteIndex(0)
    setDraft('')
  }

  function runCommand(text: string) {
    setDemoDone(true)
    submit(text)
  }

  function handleChange(value: string) {
    setDemoDone(true)
    setDraft(value)
    setPaletteIndex(0)
    setHistoryIndex(null)
  }

  function openPalette() {
    handleChange('/')
    inputRef.current?.focus()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setDemoDone(true)
    if (paletteOpen) submit(`/${matches[selected].name}`)
    else submit(draft)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (paletteOpen) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const step = event.key === 'ArrowDown' ? 1 : -1
        setPaletteIndex((selected + step + matches.length) % matches.length)
      } else if (event.key === 'Tab') {
        event.preventDefault()
        setDraft(`/${matches[selected].name}`)
      } else if (event.key === 'Escape') {
        event.preventDefault()
        setDraft('')
      }
      return
    }

    if (event.key === 'ArrowUp' && history.length > 0) {
      event.preventDefault()
      const index = Math.min((historyIndex ?? -1) + 1, history.length - 1)
      setHistoryIndex(index)
      setDraft(history[index])
    } else if (event.key === 'ArrowDown' && historyIndex !== null) {
      event.preventDefault()
      const index = historyIndex - 1
      setHistoryIndex(index < 0 ? null : index)
      setDraft(index < 0 ? '' : history[index])
    }
  }

  return (
    <div ref={rootRef} className="terminal" role="region" aria-label="Interactive terminal showing my profile">
      <div ref={bodyRef} className="terminal__body" aria-live="polite">
        {turns.length === 0 && <p className="terminal__empty">Type a command, or press / to browse them.</p>}
        {turns.map((turn) => {
          const done = turn.shown >= turn.lines.length
          return (
            <div key={turn.id} className="terminal__turn">
              <div className="terminal__user">{turn.input}</div>
              <div className={turn.error ? 'terminal__reply terminal__reply--error' : 'terminal__reply'}>
                {turn.lines.slice(0, turn.shown).map((line, index) => (
                  <span key={index} className="terminal__row">
                    {line.label && <span className="terminal__key">{line.label}: </span>}
                    {line.text}
                  </span>
                ))}
              </div>
              {done && (
                <p className="terminal__meta">
                  <span className="terminal__agent">{AGENT}</span> · {PATH}
                </p>
              )}
            </div>
          )
        })}
      </div>

      <form className="terminal__prompt-box" onSubmit={handleSubmit}>
        {paletteOpen && (
          <ul className="terminal__palette" role="listbox" aria-label="Commands">
            {matches.map((command, index) => (
              <li
                key={command.name}
                role="option"
                aria-selected={index === selected}
                data-active={index === selected}
                className="terminal__palette-item"
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setPaletteIndex(index)}
                onClick={() => runCommand(`/${command.name}`)}
              >
                <span className="terminal__palette-name">/{command.name}</span>
                {command.description && <span className="terminal__palette-desc">{command.description}</span>}
              </li>
            ))}
          </ul>
        )}

        <div className="terminal__input-block">
          <input
            ref={inputRef}
            className="terminal__input"
            value={draft}
            onChange={(event) => handleChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a command or /"
            aria-label="Terminal command"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          <div className="terminal__mode">
            <span className="terminal__agent">{AGENT}</span>
            <span className="terminal__model">Carl Magumpara</span>
            <span className="terminal__variant">portfolio</span>
          </div>
        </div>
      </form>

      <div className="terminal__footer">
        <span className="terminal__path">{PATH}</span>
        <button type="button" className="terminal__hint" onClick={openPalette}>
          <b>/</b> commands
        </button>
      </div>
    </div>
  )
}
