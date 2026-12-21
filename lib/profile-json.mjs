/**
 * Builds the public profile document served as carl.json. The homepage
 * terminal renders this same object, so the demo and the file never drift.
 */
export function buildProfileJson(config) {
  const { profile, githubUsername, technology, workExperience, projects } = config

  return {
    name: profile.name,
    title: profile.title,
    bio: profile.bio,
    contact: {
      email: profile.email,
      phone: profile.phone
    },
    links: {
      github: profile.github,
      linkedin: profile.linkedin,
      npm: profile.npm,
      resume: profile.resume
    },
    githubUsername,
    stack: Object.fromEntries(technology.map((group) => [group.title, group.items])),
    experience: workExperience.map((job) => ({
      role: job.role,
      company: job.company,
      location: job.location,
      period: job.period
    })),
    projects: projects.map((project) => ({
      name: project.name,
      description: project.description,
      href: project.href,
      tags: project.tags
    }))
  }
}
