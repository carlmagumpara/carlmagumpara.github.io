import type { CSSProperties } from 'react'
import type { IconType } from 'react-icons'
import { Reveal } from './Reveal'
import { TOOL_ICONS } from './ToolIcons'

type SkillGroup = { title: string; items: string[] }

/** Skill categories as interactive cards. Each chip lifts on hover and focus. */
export function SkillsGrid({ groups }: { groups: SkillGroup[] }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {groups.map((group, index) => (
        <Reveal key={group.title} delay={index * 60}>
          <section className="skill-group h-full rounded-xl p-4" aria-labelledby={`skill-${index}`}>
            <h3 id={`skill-${index}`} className="label-eyebrow text-faint mb-3 text-xs">
              {group.title}
            </h3>
            <ul className="flex flex-wrap gap-2">
              {group.items.map((item, chipIndex) => {
                const Icon: IconType | undefined = TOOL_ICONS[item]
                return (
                  <li key={item} className="skill-chip" style={{ '--chip-i': chipIndex } as CSSProperties}>
                    {Icon && <Icon className="skill-chip__icon" aria-hidden="true" />}
                    {item}
                  </li>
                )
              })}
            </ul>
          </section>
        </Reveal>
      ))}
    </div>
  )
}
