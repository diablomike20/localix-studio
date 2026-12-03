/**
 * Where the person is: the URL is the only live answer, and this ledger is its one writer. It
 * follows the router and, for each project route, records the project a cold launch reopens and
 * tells the desktop shell this window's route, which it saves to disk at once.
 */
import { matchPath } from 'react-router'
import { loadString, saveString } from '@localixai/mini-app-sdk/ui/storage'

import { ROUTE_PATTERNS } from '@/shared/routing/routes'
import {
  reportWorkspaceRoute,
  workspaceStorageKey,
  type WorkspaceRouteSource,
} from '@/shared/lib/workspaceWindow'

const LAST_PROJECT = () => workspaceStorageKey('localix_last_project')

/** The project a pathname shows, or `null` for any route that is not a project. */
export function projectOfPath(pathname: string): string | null {
  return matchPath(`/${ROUTE_PATTERNS.project}`, pathname)?.params.projectId ?? null
}

/** The project the last launch of this window showed, if any. */
export function loadLastProject(): string | null {
  return loadString(LAST_PROJECT())
}

/** The remembered project is gone: the next launch resolves one afresh. */
export function forgetLastProject(): void {
  saveString(LAST_PROJECT(), null)
}

/** Follow the router for the life of the window; returns the unsubscribe. */
export function installLocationLedger(router: WorkspaceRouteSource): () => void {
  let recorded: string | null = null
  const record = (pathname: string) => {
    reportWorkspaceRoute(pathname)
    const project = projectOfPath(pathname)
    if (!project || project === recorded) return
    recorded = project
    saveString(LAST_PROJECT(), project)
  }
  const onHashChange = () => record((window.location.hash.slice(1) || '/').split('?')[0] || '/')
  window.addEventListener('hashchange', onHashChange)
  const unsubscribe = router.subscribe((state) => record(state.location.pathname))
  record(router.state.location.pathname)
  return () => {
    window.removeEventListener('hashchange', onHashChange)
    unsubscribe()
  }
}
