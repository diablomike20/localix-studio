import type {
  ProjectSurface as Surface,
  ProjectSurfaceContribution,
} from '@localixai/mini-app-sdk/ui'
import { isMiniAppContributionEnabled } from './miniAppActivation'
import { useMiniAppRegistrySlice } from './useMiniAppRegistrySlice'

/**
 * Mini app components mounted for the project on screen: `workspace.background` (a poller or a
 * watcher that draws nothing) and `breadcrumb.trailing` (after the workbench breadcrumb). A surface
 * is host vocabulary, so it is not namespaced; one mini app fills each surface once.
 */
const contributions: ProjectSurfaceContribution[] = []

export function registerProjectSurface(contribution: ProjectSurfaceContribution): void {
  const taken = contributions.some(
    (candidate) =>
      candidate.surface === contribution.surface &&
      candidate.miniAppName === contribution.miniAppName,
  )
  if (!taken) contributions.push(contribution)
}

/** Drop every surface `owner` registered (a mini app reload or unload). */
export function removeProjectSurfacesOf(owner: string): void {
  for (let index = contributions.length - 1; index >= 0; index -= 1) {
    if (contributions[index]?.miniAppName === owner) contributions.splice(index, 1)
  }
}

/** A disabled mini app's fills unmount, so its poller stops with it. */
export function projectSurfacesFor(surface: Surface): ProjectSurfaceContribution[] {
  return contributions.filter(
    (contribution) =>
      contribution.surface === surface && isMiniAppContributionEnabled(contribution.miniAppName),
  )
}

/**
 * The fills of one surface, subscribed to their own slice of the registry, so a mini app that
 * registers after the first paint appears without its parent re-rendering.
 */
export function ProjectSurface({ surface, projectId }: { surface: Surface; projectId: string }) {
  const fills = useMiniAppRegistrySlice(`project-surface:${surface}`, () =>
    projectSurfacesFor(surface),
  )
  return (
    <>
      {fills.map((fill) => (
        <fill.Component
          key={`${fill.miniAppName ?? 'core'}:${fill.surface}`}
          projectId={projectId}
        />
      ))}
    </>
  )
}
