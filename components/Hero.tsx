import type { CSSProperties } from 'react'
import { FaDownload } from 'react-icons/fa'
import { FiArrowDownRight, FiMail } from 'react-icons/fi'
import { HeroTypewriter } from './HeroTypewriter'

type Profile = {
  name: string
  firstName: string
  resume: string
}

/** Opening section: name, rotating roles, and calls to action. */
export function Hero({ profile, roles }: { profile: Profile; roles: string[] }) {
  return (
    <section id="top" className="hero relative flex flex-col items-start gap-10 pt-10 pb-12 lg:pt-16">
      <div className="hero-grid" aria-hidden="true" />

      <div className="hero-copy flex flex-col items-start gap-6">
        <p className="hero-rise label-eyebrow text-label text-xs" style={{ '--d': '0ms' } as CSSProperties}>
          <span className="status-dot" aria-hidden="true" /> Available for freelance &amp; projects
        </p>

        <h1 className="hero-rise text-6xl leading-[1.05] font-bold sm:text-7xl" style={{ '--d': '90ms' } as CSSProperties}>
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
    </section>
  )
}
