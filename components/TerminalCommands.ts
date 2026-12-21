export type TerminalLine = {
  /** Optional accent label shown before the text, e.g. a stack category. */
  label?: string
  text: string
}

export type TerminalCommand = {
  name: string
  lines: TerminalLine[]
}

type Config = {
  profile: { name: string; title: string; bio: string }
  technology: { title: string; items: string[] }[]
  projects: { name: string }[]
}

/**
 * Short, readable outputs for the homepage terminal. Built from config.json,
 * so the terminal always matches the page content and carl.json.
 */
export function buildTerminalCommands(config: Config): TerminalCommand[] {
  const { profile, technology, projects } = config

  return [
    {
      name: 'whoami',
      lines: [{ text: profile.name }, { text: profile.title }, { text: profile.bio }]
    },
    {
      name: 'stack',
      lines: technology.map((group) => ({ label: group.title, text: group.items.join(', ') }))
    },
    {
      name: 'projects',
      lines: projects.map((project, index) => ({ label: String(index + 1).padStart(2, '0'), text: project.name }))
    }
  ]
}
