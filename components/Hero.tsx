import type { CSSProperties } from 'react'
import { FaDownload } from 'react-icons/fa'
import { FiArrowDownRight, FiMail } from 'react-icons/fi'
import { HeroTypewriter } from './HeroTypewriter'
import { Terminal } from './Terminal'
import type { TerminalCommand } from './TerminalCommands'

type Profile = {
  name: string
  firstName: string
  resume: string
}

/** Opening section: name, rotating roles, calls to action, and the terminal demo. */
export function Hero({ profile, roles, commands }: { profile: Profile; roles: string[]; commands: TerminalCommand[] }) {
  return (
    <section id="top" className="hero relative grid items-center gap-10 pt-10 pb-12 lg:grid-cols-[1fr_1.05fr] lg:gap-12 lg:pt-16">
      <div className="hero-grid" aria-hidden="true" />

      <div className="hero-copy flex flex-col items-start gap-6">
        <p className="hero-rise label-eyebrow text-label text-xs" style={{ '--d': '0ms' } as CSSProperties}>
          <span className="status-dot" aria-hidden="true" /> Available for freelance &amp; projects
        </p>

        <h1 className="hero-rise text-5xl leading-[1.05] font-bold sm:text-6xl" style={{ '--d': '90ms' } as CSSProperties}>
          Hi, I&apos;m <span className="brand-text">{profile.firstName}</span>.
        </h1>

        <p className="hero-rise brand-text min-h-7 text-xl font-semibold sm:text-2xl" style={{ '--d': '180ms' } as CSSProperties}>
          <HeroTypewriter lines={roles} />
        </p>

        <div className="hero-rise flex flex-wrap items-center gap-3" style={{ '--d': '270ms' } as CSSProperties}>
          <a href="#projects" className="btn-primary">
            View projects <FiArrowDownRight className="ml-1.5" aria-hidden="true" />
          </a>
          <a href="#contact" className="btn-outline">
            <FiMail aria-hidden="true" /> Contact me
          </a>
          <a href={profile.resume} download className="link-brand inline-flex items-center gap-2 text-sm font-semibold">
            <FaDownload aria-hidden="true" /> Resume
          </a>
        </div>
      </div>

      <div className="hero-rise min-w-0" style={{ '--d': '360ms' } as CSSProperties}>
        <Terminal commands={commands} />
      </div>
    </section>
  )
}
