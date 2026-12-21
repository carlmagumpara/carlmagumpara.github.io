import { useEffect, useRef, useState } from 'react'
import { useLoaderDone } from './LoaderContext'
import type { TerminalCommand } from './TerminalCommands'

const PROMPT = 'carl@portfolio:~$'
const DEFAULT_COMMAND = 'whoami'
const TYPE_MIN_MS = 30
const TYPE_JITTER_MS = 40
const LINE_MS = 60

/**
 * Interactive terminal. Each command button types its command, then prints a
 * short output line by line. The first command runs once the terminal scrolls
 * into view; clicking any command (including the active one) runs it again.
 */
export function Terminal({ commands }: { commands: TerminalCommand[] }) {
  const loaderDone = useLoaderDone()
  const rootRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)
  const [active, setActive] = useState(DEFAULT_COMMAND)
  const [run, setRun] = useState(0)
  const [typed, setTyped] = useState(0)
  const [shown, setShown] = useState(0)

  const current = commands.find((command) => command.name === active) ?? commands[0]
  const command = current.name
  const lines = current.lines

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
    if (!inView || !loaderDone) return

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTyped(command.length)
      setShown(lines.length)
      return
    }

    setTyped(0)
    setShown(0)
    let timer = 0
    let index = 0
    let outputCount = 0

    const showLine = () => {
      outputCount += 1
      setShown(outputCount)
      if (outputCount < lines.length) timer = window.setTimeout(showLine, LINE_MS)
    }

    const typeNext = () => {
      index += 1
      setTyped(index)
      if (index < command.length) {
        timer = window.setTimeout(typeNext, TYPE_MIN_MS + Math.random() * TYPE_JITTER_MS)
      } else {
        timer = window.setTimeout(showLine, 250)
      }
    }

    timer = window.setTimeout(typeNext, 300)
    return () => window.clearTimeout(timer)
  }, [inView, loaderDone, command, lines, run])

  // Keep the newest output in view as it streams in.
  useEffect(() => {
    const body = bodyRef.current
    if (body) body.scrollTop = body.scrollHeight
  }, [shown])

  function runCommand(name: string) {
    setActive(name)
    setRun((count) => count + 1)
  }

  const typing = typed < command.length
  const finished = shown >= lines.length && !typing

  return (
    <div ref={rootRef} className="terminal" role="region" aria-label="Interactive terminal showing my profile">
      <div className="terminal__bar">
        <span className="terminal__dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="terminal__title">carl — zsh</span>
        <div className="terminal__commands" role="group" aria-label="Terminal commands">
          {commands.map((item) => (
            <button
              key={item.name}
              type="button"
              className="terminal__command"
              aria-pressed={item.name === command}
              onClick={() => runCommand(item.name)}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>

      <div ref={bodyRef} className="terminal__body">
        <p className="terminal__line">
          <span className="terminal__prompt">{PROMPT}</span> <span>{command.slice(0, typed)}</span>
          {typing && <span className="terminal__caret" aria-hidden="true" />}
        </p>
        {shown > 0 && (
          <div className="terminal__output">
            {lines.slice(0, shown).map((line, index) => (
              <span key={index} className="terminal__row">
                {line.label && <span className="terminal__key">{line.label}: </span>}
                {line.text}
              </span>
            ))}
          </div>
        )}
        {finished && (
          <p className="terminal__line">
            <span className="terminal__prompt">{PROMPT}</span>{' '}
            <span className="terminal__caret" aria-hidden="true" />
          </p>
        )}
      </div>
    </div>
  )
}
