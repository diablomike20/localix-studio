/**
 * Tiny fan-out bus for "files changed on disk under a project's folder". The app's workspace
 * sync (`app/workspaceResourceSync.ts`) publishes each `fs.changed` frame here; the file tree,
 * the editors and the mini apps subscribe and refresh what changed.
 *
 * Lives in `shared` so the features couple only through this mediator, never directly. Unlike `inspectorBus` — a single-
 * handler request channel owned by the inspector grid — this is a multi-subscriber
 * fan-out, because more than one view may care about a tree change.
 */

export interface FsChange {
  projectId: string
  /** Absolute directory paths whose contents changed. EMPTY = coarse "reload all". */
  paths: string[]
  changedPaths?: string[] | null
  live?: boolean
}

type Listener = (change: FsChange) => void

const listeners = new Set<Listener>()

/** Announce a project's file-tree change. */
export function publishFsChange(change: FsChange): void {
  for (const l of listeners) l(change)
}

/** Subscribe to file-tree changes; returns an unsubscribe fn. */
export function onFsChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
