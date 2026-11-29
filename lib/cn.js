import { twMerge } from 'tailwind-merge'

/** Small class-name helper: drops falsy values and resolves Tailwind conflicts. */
export function cn(...classes) {
  return twMerge(classes.filter(Boolean).join(' '))
}
