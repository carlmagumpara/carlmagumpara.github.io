import { Badges, Card, Eyebrow, GroupLabel } from '../../components/Card'
import { ContactForm } from '../../components/ContactForm'
import { CopyEmail } from '../../components/CopyEmail'
import { ProjectShowcase } from '../../components/ProjectShowcase'
import { FaCommentDots, FaDiscord, FaDownload, FaFacebookF, FaGlobe, FaGithub, FaLinkedin, FaNpm, FaPhone } from 'react-icons/fa'
import { GitHubFollowers } from '../../components/GitHubFollowers'
import { HeroTypewriter } from '../../components/HeroTypewriter'
import { LocalTime } from '../../components/LocalTime'
import { useLoaderDone } from '../../components/LoaderContext'
// Temporarily hidden: landing page visitor analytics card.
// import { VisitorStatsCard } from '../../components/VisitorStatsCard'
import { spotifyUrl } from '../../lib/api'
import lastPlayed from '../../data/last-played.json'
import { SpotifyBanner } from 'spotify-now-playing-banner'
import 'spotify-now-playing-banner/styles.css'
import config from '../../config.json'

export { Page }

const { profile, technology, githubUsername, workExperience, projects } = config
const roles = profile.roles?.length ? profile.roles : [profile.title]

function Page() {
  // Defer the third-party contribution charts until the splash is gone.
  const loaderDone = useLoaderDone()

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-6 md:px-0">
      
      <main className="flex grow flex-col">
        <div className="grid w-full grid-cols-1 items-start gap-3 py-8 lg:grid-cols-3">
          <div className="contents lg:col-span-2 lg:flex lg:flex-col lg:gap-3">
            <Card className="order-1">
              <div className="flow-root">
                <div className="relative mx-auto mb-4 w-36 sm:float-right sm:mb-2 sm:ml-6 sm:w-32 sm:[shape-margin:1rem] sm:[shape-outside:circle(50%)]">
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

                <h1 className="mt-1 flex flex-col items-center justify-center text-center sm:items-start sm:text-left">
                  <span className="text-4xl md:text-3xl">
                    Hi, I&apos;m <span className="brand-text font-bold">{profile.firstName}</span>.
                  </span>
                  <span className="brand-text mt-1 min-h-7 text-lg font-semibold sm:text-xl md:min-h-6 md:text-base">
                    <HeroTypewriter lines={roles} />
                  </span>
                </h1>

                <div className="text-muted mt-3 space-y-3 text-sm">
                  <p>{profile.bio}</p>
                  <a
                    href={profile.resume}
                    download
                    className="link-brand inline-flex items-center gap-2 font-semibold"
                  >
                    <FaDownload aria-hidden="true" /> Resume
                  </a>
                </div>

              </div>
            </Card>

            <div className="order-3 grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2">
              <Card className="sm:col-span-2">
                <Eyebrow>Currently</Eyebrow>
                <p className="text-muted text-sm font-medium">Available for freelance &amp; projects</p>
                <p className="text-muted mt-2 text-sm">
                  I build and maintain full-stack systems—web, APIs, and mobile—focused on quality and long-term
                  maintainability.
                </p>
              </Card>

              <Card className="sm:col-span-2" id="projects">
                <ProjectShowcase projects={projects} />
              </Card>

              <Card className="sm:col-span-2" id="work-experience">
                <Eyebrow>Work Experience</Eyebrow>
                <ul className="mt-3 flex flex-col gap-6">
                  {workExperience.map((job) => (
                    <li key={job.company}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <h3 className="text-sm font-semibold">{job.role}</h3>
                        <span className="text-faint text-xs">{job.period}</span>
                      </div>
                      <p className="text-muted mt-1 text-xs">
                        {job.company} · {job.location}
                      </p>
                      <ul className="text-muted mt-2 list-disc space-y-1 pl-5 text-sm">
                        {job.bullets.map((bullet) => (
                          <li key={bullet}>{bullet}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="sm:col-span-2">
                <div className="flex justify-between items-center">
                  <Eyebrow>GitHub</Eyebrow>
                  <GitHubFollowers />
                </div>

                <p className="text-sm font-medium">Contributions</p>
                <p className="text-muted mt-1 text-sm">Recent activity from my GitHub profile.</p>
                
                <div className="mt-3 overflow-x-auto">
                  <img
                    src={`https://ghchart.rshah.org/fb7185/${githubUsername}`}
                    alt={`${profile.name} GitHub contributions chart`}
                    className="max-w-none"
                    loading="lazy"
                  />
                </div>
                <div className="mt-3 overflow-x-auto">
                  <img key={String(loaderDone)} src={`https://github.pumbas.net/api/contributions/${githubUsername}?colour=FB7185`} alt={`${githubUsername}'s GitHub contributions`} />
                </div>
                <a
                  href={profile.github}
                  target="_blank"
                  rel="noreferrer"
                  className="link-brand mt-3 text-sm font-semibold"
                >
                  View profile →
                </a>
              </Card>

              <Card className="sm:col-span-2" id="contact">
                <Eyebrow>Get in touch</Eyebrow>
                <p className="text-muted mt-1 text-sm">
                  Have a project in mind or just want to say hi? Send a message and I&apos;ll get back to you.
                </p>
                <div className="mt-5 grid gap-6 md:grid-cols-[1.5fr_1fr] md:gap-8">
                  <ContactForm />
                  <aside className="md:border-base-200 md:border-l md:pl-8">
                    <Eyebrow>Direct lines</Eyebrow>
                    <ul className="flex flex-col gap-2 text-sm">
                      <li>
                        <CopyEmail email={profile.email} />
                      </li>
                      <li className="text-muted flex items-center gap-2">
                        <FaPhone /> {profile.phone}
                      </li>
                    </ul>
                    <div className="mt-6">
                      <Eyebrow>Elsewhere</Eyebrow>
                      <ul className="flex flex-wrap justify-start gap-4 text-xl">
                        <li className="transition-all ease-in-out hover:scale-110 hover:text-brand-start">
                          <a href={profile.github} target="_blank" rel="noreferrer" aria-label="GitHub">
                            <FaGithub />
                          </a>
                        </li>
                        <li className="transition-all ease-in-out hover:scale-110 hover:text-brand-start">
                          <a href={profile.linkedin} target="_blank" rel="noreferrer" aria-label="LinkedIn">
                            <FaLinkedin />
                          </a>
                        </li>
                        <li className="transition-all ease-in-out hover:scale-110 hover:text-brand-start">
                          <a href={profile.facebook} target="_blank" rel="noreferrer" aria-label="Facebook">
                            <FaFacebookF />
                          </a>
                        </li>
                        <li className="transition-all ease-in-out hover:scale-110 hover:text-brand-start">
                          <a href={profile.discord} target="_blank" rel="noreferrer" aria-label="Discord">
                            <FaDiscord />
                          </a>
                        </li>
                        <li className="transition-all ease-in-out hover:scale-110 hover:text-brand-start">
                          <a href={profile.npm} target="_blank" rel="noreferrer" aria-label="npm">
                            <FaNpm />
                          </a>
                        </li>
                        <li className="transition-all ease-in-out hover:scale-110 hover:text-brand-start">
                          <a href={profile.appbuildersph} target="_blank" rel="noreferrer" aria-label="App Builders PH">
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

              <LocalTime />

              {/* Temporarily hidden: landing page visitor analytics card. */}
              {/* <VisitorStatsCard /> */}

              <SpotifyBanner
                className="w-full sm:col-span-2"
                initialStatus={{ ...lastPlayed, playing: false }}
                endpoint={spotifyUrl()}
              />
            </div>
          </div>

          <div className="contents lg:flex lg:flex-col lg:gap-3">
            <Card className="order-2" id="technology">
              <Eyebrow>Stack &amp; Tools</Eyebrow>
              <p className="text-muted mb-4 text-xs">32+ tools used across backend, frontend, mobile, and database work.</p>
              <div className="flex flex-col gap-3">
                {technology.map((group) => (
                  <div key={group.title}>
                    <GroupLabel>{group.title}</GroupLabel>
                    <Badges items={group.items} />
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>

        <footer className="text-muted pb-8 text-center text-sm">
          Designed &amp; built by {profile.name} · © {new Date().getFullYear()}
        </footer>
      </main>
    </div>
  )
}
