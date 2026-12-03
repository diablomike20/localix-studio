import { useCallback } from 'react'
import { useNavigate, useParams } from 'react-router'
import { isSectionId, scopePath, type SectionId } from '@/shared/routing/routes'

/**
 * The URL is the source of truth for where the workbench is: a project (`/project/:projectId`)
 * and the rail section open in it. Navigators build addresses through `routes.ts` only. The index
 * (`/`) has no project and resolves to one before anything is addressable.
 */
export interface RoutedNavigation {
  projectId: string | null
  sectionId: SectionId | null
  /** Open a rail section of the current project, or close it with `null`. */
  openSection: (id: SectionId | null) => void
  switchProject: (id: string) => void
  /** Replace the current entry (the index's redirect, a normalization). */
  goReplace: (path: string) => void
}

export function useRoutedNavigation(): RoutedNavigation {
  const params = useParams()
  const navigate = useNavigate()
  const projectId = params.projectId ?? null
  const sectionId = isSectionId(params.section) ? params.section : null

  const go = useCallback((path: string) => void navigate(path), [navigate])
  const goReplace = useCallback(
    (path: string) => void navigate(path, { replace: true }),
    [navigate],
  )
  const openSection = useCallback(
    (id: SectionId | null) => go(projectId ? scopePath(projectId, id) : '/'),
    [go, projectId],
  )
  const switchProject = useCallback((id: string) => go(scopePath(id, sectionId)), [go, sectionId])

  return { projectId, sectionId, openSection, switchProject, goReplace }
}
