import type { WorkspaceEvent } from './workspace-events'

/**
 * The live frames of Studio's workspace to the sockets that show it: one project's (its terminals,
 * language servers and watched files) to the sockets watching that project, and the user's own
 * (`resources.changed` pokes) to every socket of the user. Live only, with no replay: a socket that
 * reconnects re-reads what it shows from the owners (P11, poke and pull).
 */

/** `project` null: the user's own frame, for every socket of theirs. */
export type WorkspaceListener = (project: string | null, data: string) => void

export function createWorkspaceStream() {
  const listeners = new Map<string, Set<WorkspaceListener>>()
  const deliver = (userId: string, project: string | null, event: WorkspaceEvent): void => {
    const set = listeners.get(userId)
    if (!set || set.size === 0) return
    const data = JSON.stringify(event)
    for (const listener of set) listener(project, data)
  }
  return {
    /** A frame of one project. */
    publish(userId: string, projectId: string, event: WorkspaceEvent): void {
      deliver(userId, projectId, event)
    },
    /** A frame for every socket of the user, whatever they watch. */
    publishToUser(userId: string, event: WorkspaceEvent): void {
      deliver(userId, null, event)
    },
    subscribe(userId: string, listener: WorkspaceListener): () => void {
      const set = listeners.get(userId) ?? new Set<WorkspaceListener>()
      listeners.set(userId, set)
      set.add(listener)
      return () => {
        set.delete(listener)
        if (set.size === 0) listeners.delete(userId)
      }
    },
  }
}

export type WorkspaceStream = ReturnType<typeof createWorkspaceStream>
export type { WorkspaceEvent }
