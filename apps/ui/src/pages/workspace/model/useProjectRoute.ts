import { useEffect } from 'react'

import { useProjectStore } from '@/entities/project'
import type { Project } from '@/shared/api/contracts'
import { forgetLastProject, loadLastProject } from '@/shared/lib/locationLedger'
import { scopePath } from '@/shared/routing/routes'

/**
 * The project a route without a usable one lands on: the one this window showed last, then the
 * default project, then the first. `null` when there is no project yet.
 */
export function landingProject(projects: readonly Project[], last: string | null): string | null {
  const known = (id: string | null) => (id && projects.some((p) => p.id === id) ? id : null)
  return known(last) ?? (projects.find((p) => p.isDefault) ?? projects[0])?.id ?? null
}

/**
 * Keeps the URL naming a project that exists, and the project store following the URL (one way:
 * the URL is the source of truth). A route to a project the database no longer has, or to none,
 * is replaced with the landing project, silently: nothing the person did is wrong.
 */
export function useProjectRoute(
  routeProjectId: string | null,
  goReplace: (path: string) => void,
  enabled = true,
): { loaded: boolean; projectId: string | null } {
  const projects = useProjectStore((s) => s.projects)
  const loaded = useProjectStore((s) => s.projectsLoaded)
  const known = routeProjectId !== null && projects.some((p) => p.id === routeProjectId)

  useEffect(() => {
    if (!loaded) void useProjectStore.getState().loadProjects()
  }, [loaded])

  useEffect(() => {
    if (!enabled || !loaded || known) return
    if (routeProjectId !== null && routeProjectId === loadLastProject()) forgetLastProject()
    const target = landingProject(projects, loadLastProject())
    if (target) goReplace(scopePath(target))
  }, [enabled, loaded, known, routeProjectId, projects, goReplace])

  useEffect(() => {
    if (known) useProjectStore.getState().selectProject(routeProjectId)
  }, [known, routeProjectId])

  return { loaded, projectId: known ? routeProjectId : null }
}
