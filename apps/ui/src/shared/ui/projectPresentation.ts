import { Folder, Globe, type LucideIcon } from 'lucide-react'

/**
 * How a project — and the absence of one — is drawn, in one place. The wording is the product's,
 * "No project", and its glyph is a Globe because no project is the global place (`~/.localix`
 * rather than a working directory).
 */
export interface ProjectPresentation {
  label: string
  icon: LucideIcon
}

/** The glyph of a project row, whatever its name. */
export const PROJECT_ICON: LucideIcon = Folder

/** The choice that belongs to no project. */
export const NO_PROJECT: ProjectPresentation = { label: 'No project', icon: Globe }

/** Label and icon for a project, or for "No project" when there is none. */
export function projectPresentation(
  project: { name: string } | null | undefined,
): ProjectPresentation {
  return project ? { label: project.name, icon: PROJECT_ICON } : NO_PROJECT
}
