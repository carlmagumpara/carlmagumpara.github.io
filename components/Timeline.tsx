import { Reveal } from './Reveal'

type Job = {
  company: string
  location: string
  role: string
  period: string
  bullets: string[]
}

/** Work history as a vertical timeline. Each role expands to show its highlights. */
export function Timeline({ jobs }: { jobs: Job[] }) {
  return (
    <ol className="timeline">
      {jobs.map((job, index) => (
        <li key={`${job.company}-${job.role}`} className="timeline__item">
          <Reveal delay={index * 90}>
            <details className="timeline__details" open={index === 0}>
              <summary className="timeline__summary">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <span className="text-base font-semibold">{job.role}</span>
                  <span className="text-faint text-xs">{job.period}</span>
                </span>
                <span className="text-muted mt-1 block text-xs">
                  {job.company} · {job.location}
                </span>
              </summary>
              <ul className="text-muted mt-3 list-disc space-y-1.5 pl-5 text-sm">
                {job.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            </details>
          </Reveal>
        </li>
      ))}
    </ol>
  )
}
