import { Badges } from '../../components/Card'
import { ProjectCarousel } from '../../components/ProjectCarousel'
import { SectionPage } from '../../components/SectionPage'
import config from '../../config.json'

const { projects } = config

export { Page }

function Page() {
  return (
    <SectionPage eyebrow="Portfolio" title="Projects" description="Things I've designed, built, and shipped.">
      {projects.length > 0 ? (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {projects.map((project) => {
            const links = 'links' in project ? project.links : undefined

            return (
              <li key={project.name} className="flex flex-col rounded-xl border border-base-200 p-4">
                <h2 className="text-base font-semibold">
                  <a href={project.href} target="_blank" rel="noreferrer" className="link-brand">
                    {project.name} →
                  </a>
                </h2>
                <p className="text-muted mt-1 text-sm">{project.description}</p>
                {links && links.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {links.map((link) => (
                      <a key={link.href} href={link.href} target="_blank" rel="noreferrer" className="link-brand">
                        {link.label} ↗
                      </a>
                    ))}
                  </div>
                )}
                <ProjectCarousel images={project.images} name={project.name} />
                <div className="mt-auto pt-3">
                  <Badges items={project.tags} />
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-muted text-sm">Projects coming soon — check back shortly.</p>
      )}
    </SectionPage>
  )
}
