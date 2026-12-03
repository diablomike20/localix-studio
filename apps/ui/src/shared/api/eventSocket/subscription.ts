import type { WorkspaceEvent } from '@localixai/api/client'

import { conn, isOpen } from './state'

/**
 * Who receives what: the workspace stream's handlers, the extension frames' handlers by tag, and
 * the projects this tab watches.
 */
export type WorkspaceEventHandler = (projectId: string | null, event: WorkspaceEvent) => void
export type FrameHandler = (json: string) => void

export const workspaceHandlers = new Set<WorkspaceEventHandler>()
export const frameHandlers = new Map<string, Set<FrameHandler>>()

// ---------------------------------------------------------------------------
// Watched projects
// ---------------------------------------------------------------------------
// The server sends a project's events (file changes, terminals, language servers) only to a
// connection that watches it; user-wide events (`resources.changed`) reach every connection.
// REFCOUNTED like the socket itself: several surfaces show the same project, each watches on its
// own, and only the last release drops it. Every open re-declares the whole set, since the server
// forgets a closed connection's watches.
const watchedProjects = new Map<string, number>()
const WATCH_IDS_PER_COMMAND = 64

function sendWatch(t: 'workspace.watch' | 'workspace.unwatch', projectIds: string[]): void {
  // Fire-and-forget, NOT `request()`: a declaration, not a call. Nothing awaits it, and the RPC
  // path would retain the socket and arm a timeout. A closed socket drops it: the next open
  // re-declares everything from `watchedProjects`.
  if (!isOpen(conn.socket)) return
  for (let i = 0; i < projectIds.length; i += WATCH_IDS_PER_COMMAND) {
    const chunk = projectIds.slice(i, i + WATCH_IDS_PER_COMMAND)
    conn.socket.send(JSON.stringify({ id: `w${++conn.nextRequestId}`, t, projectIds: chunk }))
  }
}

/** Declares every watched project on a socket that just opened. */
export function declareWatchedProjects(): void {
  if (watchedProjects.size > 0) sendWatch('workspace.watch', [...watchedProjects.keys()])
}

export function watchedProjectIds(): string[] {
  return [...watchedProjects.keys()]
}

export function watchProject(projectId: string): () => void {
  const count = watchedProjects.get(projectId) ?? 0
  watchedProjects.set(projectId, count + 1)
  if (count === 0) sendWatch('workspace.watch', [projectId])
  let released = false
  return () => {
    // Guard double-release: React StrictMode runs cleanup twice, and a second decrement would
    // drop a watch another mounted surface still owns.
    if (released) return
    released = true
    const current = watchedProjects.get(projectId) ?? 0
    if (current > 1) {
      watchedProjects.set(projectId, current - 1)
      return
    }
    watchedProjects.delete(projectId)
    sendWatch('workspace.unwatch', [projectId])
  }
}

export function clearSubscriptions(): void {
  watchedProjects.clear()
  workspaceHandlers.clear()
  frameHandlers.clear()
}
