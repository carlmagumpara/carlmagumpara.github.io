import { Card, Eyebrow } from '../../components/Card'
import { ContactForm } from '../../components/ContactForm'
import { CopyButton } from '../../components/CopyButton'
import { CopyEmail } from '../../components/CopyEmail'
import { FaDiscord, FaFacebookF, FaGlobe, FaGithub, FaLinkedin, FaNpm, FaPhone } from 'react-icons/fa'
import { GitHubFollowers } from '../../components/GitHubFollowers'
import { Hero } from '../../components/Hero'
import { LocalTime } from '../../components/LocalTime'
import { useLoaderDone } from '../../components/LoaderContext'
import { ProjectShowcase } from '../../components/ProjectShowcase'
import { Reveal } from '../../components/Reveal'
import { SiteHeader } from '../../components/SiteHeader'
import { SkillsGrid } from '../../components/SkillsGrid'
import { Timeline } from '../../components/Timeline'
// Temporarily hidden: landing page visitor analytics card.
// import { VisitorStatsCard } from '../../components/VisitorStatsCard'
import { spotifyUrl } from '../../lib/api'
import { buildTerminalCommands } from '../../components/TerminalCommands'
import lastPlayed from '../../data/last-played.json'
import { SpotifyBanner } from 'spotify-now-playing-banner'
import 'spotify-now-playing-banner/styles.css'
import config from '../../config.json'

export { Page }

const { profile, technology, githubUsername, workExperience, projects } = config
const roles = profile.roles?.length ? profile.roles : [profile.title]
const terminalCommands = buildTerminalCommands(config)
const toolCount = technology.reduce((total, group) => total + group.items.length, 0)
const navItems = [
  { id: 'projects', label: 'Projects' },
  { id: 'skills', label: 'Skills' },
  { id: 'about', label: 'About' },
  { id: 'contact', label: 'Contact' }
]

function Page() {
  // Defer the third-party contribution charts until the splash is gone.
  const loaderDone = useLoaderDone()

  return (
    <>
      <SiteHeader items={navItems} brand={profile.firstName}>
        <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 px-6 pt-16 pb-10 md:pt-8 lg:px-8">
        <Hero profile={profile} roles={roles} commands={terminalCommands} />

        <Reveal>
          <Card id="projects" className="scroll-mt-24">
            <ProjectShowcase projects={projects} />
          </Card>
        </Reveal>

        <Reveal variant="left">
          <Card id="skills" className="scroll-mt-24">
            <Eyebrow>Stack &amp; Tools</Eyebrow>
            <p className="text-muted mb-4 text-sm">
              {toolCount}+ tools across {technology.length} areas, from backend and frontend to mobile and databases.
            </p>
            <SkillsGrid groups={technology} />
          </Card>
        </Reveal>

        <Reveal variant="right">
          <Card id="about" className="scroll-mt-24">
            <Eyebrow>About</Eyebrow>
            <div className="grid gap-6 md:grid-cols-[10rem_1fr] md:gap-8">
              <div className="relative mx-auto w-36 md:mx-0 md:w-40">
                <img
                  src="/avatar.jpg"
                  alt={`${profile.name} avatar`}
                  width={500}
                  height={500}
                  className="brand-gradient h-auto w-full rounded-full p-2 object-cover"
                />
                <span className="avatar-status" role="status">
                  Probably fixing bugs
                </span>
              </div>
              <div className="text-muted space-y-3 text-sm leading-relaxed">
                <p>{profile.bio}</p>
                <p>
                  I build and maintain full-stack systems—web, APIs, and mobile—focused on quality and long-term
                  maintainability.
                </p>
              </div>
            </div>

            <div className="mt-8">
              <h3 className="label-eyebrow text-label mb-4 text-xs">Experience</h3>
              <Timeline jobs={workExperience} />
            </div>
          </Card>
        </Reveal>

        <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2">
          <Reveal>
            <LocalTime />
          </Reveal>

          <Reveal className="sm:col-span-2">
            <Card>
              <div className="flex items-center justify-between">
                <Eyebrow>GitHub</Eyebrow>
                <GitHubFollowers />
              </div>

              <p className="text-sm font-medium">Contributions</p>
              <p className="text-muted mt-1 text-sm">Recent activity from my GitHub profile.</p>

              <div className="mt-3 overflow-x-auto">
                <img
                  src={`https://ghchart.rshah.org/fb7185/${githubUsername}`}
                  alt={`${profile.name} GitHub contributions chart`}
                  className="w-full max-w-none"
                  loading="lazy"
                />
              </div>
              <div className="mt-3 overflow-x-auto">
                <img
                  key={String(loaderDone)}
                  src={`https://github.pumbas.net/api/contributions/${githubUsername}?colour=FB7185`}
                  alt={`${githubUsername}'s GitHub contributions`}
                  className="w-full"
                />
              </div>
              <a href={profile.github} target="_blank" rel="noreferrer" className="link-brand mt-3 text-sm font-semibold">
                View profile →
              </a>
            </Card>
          </Reveal>

          <Reveal className="sm:col-span-2">
            <SpotifyBanner
              className="w-full"
              initialStatus={{ ...lastPlayed, playing: false }}
              endpoint={spotifyUrl()}
            />
          </Reveal>
        </div>

        <Reveal variant="scale">
          <Card id="contact" className="scroll-mt-24">
            <Eyebrow>Get in touch</Eyebrow>
            <p className="text-muted mt-1 text-sm">
              Have a project in mind or just want to say hi? Send a message and I&apos;ll get back to you.
            </p>
            <div className="mt-5 grid gap-6 md:grid-cols-[1.5fr_1fr] md:gap-8">
              <ContactForm />
              <aside className="md:border-base-200 md:border-l md:pl-8">
                <Eyebrow>Direct lines</Eyebrow>
                <ul className="flex flex-col gap-3 text-sm">
                  <li>
                    <CopyEmail email={profile.email} />
                  </li>
                  <li className="text-muted flex flex-wrap items-center gap-2">
                    <FaPhone aria-hidden="true" />
                    <span>{profile.phone}</span>
                    <CopyButton value={profile.phone} label="phone number" />
                  </li>
                </ul>
                <div className="mt-6">
                  <Eyebrow>Elsewhere</Eyebrow>
                  <ul className="flex flex-wrap justify-start gap-3 text-xl">
                    <li>
                      <a className="social-link" href={profile.github} target="_blank" rel="noreferrer" aria-label="GitHub">
                        <FaGithub />
                      </a>
                    </li>
                    <li>
                      <a className="social-link" href={profile.linkedin} target="_blank" rel="noreferrer" aria-label="LinkedIn">
                        <FaLinkedin />
                      </a>
                    </li>
                    <li>
                      <a className="social-link" href={profile.facebook} target="_blank" rel="noreferrer" aria-label="Facebook">
                        <FaFacebookF />
                      </a>
                    </li>
                    <li>
                      <a className="social-link" href={profile.discord} target="_blank" rel="noreferrer" aria-label="Discord">
                        <FaDiscord />
                      </a>
                    </li>
                    <li>
                      <a className="social-link" href={profile.npm} target="_blank" rel="noreferrer" aria-label="npm">
                        <FaNpm />
                      </a>
                    </li>
                    <li>
                      <a className="social-link" href={profile.appbuildersph} target="_blank" rel="noreferrer" aria-label="App Builders PH">
                        <FaGlobe />
                      </a>
                    </li>
                  </ul>
                </div>
                <p className="text-muted mt-6 text-sm">
                  Prefer email? Reach me directly at{' '}
                  <a href={`mailto:${profile.email}`} className="link-brand font-semibold">
                    {profile.email}
                  </a>
                  .
                </p>
              </aside>
            </div>
          </Card>
        </Reveal>

        <footer className="text-muted pt-4 pb-8 text-center text-sm">
          Designed &amp; built by {profile.name} · © {new Date().getFullYear()}
          </footer>
        </main>
      </SiteHeader>
    </>
  )
}
