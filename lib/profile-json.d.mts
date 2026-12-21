export type ProfileJson = {
  name: string
  title: string
  bio: string
  contact: { email: string; phone: string }
  links: { github: string; linkedin: string; npm: string; resume: string }
  githubUsername: string
  stack: Record<string, string[]>
  experience: { role: string; company: string; location: string; period: string }[]
  projects: { name: string; description: string; href: string; tags: string[] }[]
}

export function buildProfileJson(config: unknown): ProfileJson
