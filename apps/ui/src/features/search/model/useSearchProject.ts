import { useMemo } from 'react'
import { useProjectStore } from '@/entities/project'

export interface SearchProjectOption {
  id: string
  name: string
}

/**
 * The project a search looks in by default, one rule for the palette and the Search tab alike: the
 * project the search was opened for, else the project on screen. Also every project, for picking
 * another.
 */
export function useSearchProject(scope: string | null): {
  projectId: string | null
  projects: SearchProjectOption[]
} {
  const active = useProjectStore((s) => s.activeProjectId)
  const projectId = scope ?? active
  // The store's own array (a stable reference), shaped once per change: a selector that built new
  // objects on every read would never compare equal and re-render forever.
  const roster = useProjectStore((s) => s.projects)
  const projects = useMemo(
    () => roster.map((project) => ({ id: project.id, name: project.name })),
    [roster],
  )
  return { projectId, projects }
}
