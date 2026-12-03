import type { WorkspaceStream } from '../realtime/workspace-stream'
import { backoffMs } from '@localixai/mini-app-sdk/backoff'
import { createDirWatcher, type DirWatcherHandle, type FsChange } from './watcher'

/**
 * Resolve a project's watch root. Returns `null` when the cwd can't be
 * resolved — in that case the project simply has no live watcher and the UI keeps its
 * manual Refresh. Kept agnostic so the projects service owns the project→folder knowledge.
 */
export type ResolveWatchRoot = (
  userId: string,
  projectId: string,
) => Promise<{ root: string; local: boolean } | null>

/** The recursive-watcher factory; matches {@link createDirWatcher}. Injectable so the
 *  refcount/eviction/publish logic can be tested with a fake watcher (no real fs). A factory
 *  that does not report entries (`changes` omitted) means "unknown" — the same as `null`. */
export type WatcherFactory = (
  root: string,
  onChange: (absDirs: string[] | null, changes?: FsChange[] | null) => void,
  opts?: { quietMs?: number; onError?: (err: unknown) => void },
) => DirWatcherHandle

export interface FileWatchDeps {
  stream: Pick<WorkspaceStream, 'publish'>
  resolveRoot: ResolveWatchRoot
  /** Max concurrently-watched roots; the least-recently-armed is evicted past this. */
  maxRoots?: number
  /** Defaults to the real recursive fs watcher; overridden in tests. */
  createWatcher?: WatcherFactory
  /**
   * Called with a watched ROOT whenever its tree changed, before the per-project
   * events go out. Lets a caller drop anything it memoized about that tree (the
   * quick-open file list) on the precise signal rather than a timeout. Kept as a
   * dep so this feature stays agnostic about who caches what.
   *
   * `changes` carries the changed ENTRIES with their create/update/delete type, for a consumer
   * that has to name files rather than reload a view — a language server never heard about a
   * terminal edit, a build or a branch switch, because only the agent's own writes reached it.
   * `null` when they are not known (an overflowing burst, a failed watcher): such a consumer
   * must not read it as "nothing changed".
   */
  onRootChanged?: (root: string, changes: FsChange[] | null) => void
  /** Clock for the failure backoff; overridden in tests. */
  now?: () => number
}

/** One live recursive watcher + the projects sharing its root. */
interface RootEntry {
  root: string
  handle: DirWatcherHandle
  projects: Map<string, { userId: string; projectId: string }>
  /** Monotonic recency stamp; the smallest is evicted first under cap pressure. */
  lastTouch: number
}

const DEFAULT_MAX_ROOTS = 48
/** Backoff after a watcher failure: 1s, 2s, 4s … capped — see `arm`. */
const RETRY_BASE_MS = 1_000
const RETRY_MAX_MS = 60_000

/**
 * Lazily armed filesystem-change broadcaster for the workspace file tree. ONE
 * recursive watcher per canonical cwd, reference-counted by the projects that share
 * it (so an owner and a reviewer/worker in the same directory cost a single
 * inotify handle). On a debounced change it publishes a `fs.changed` event per
 * sharing project; the UI invalidates exactly the listed directories.
 *
 * Bounded by an LRU cap on watched roots (a long-lived server never accumulates
 * watchers without limit) and by per-project `release()` on delete. Local-only — see
 * {@link ResolveWatchRoot}.
 */
export function createFileWatchService(deps: FileWatchDeps) {
  const maxRoots = deps.maxRoots ?? DEFAULT_MAX_ROOTS
  const makeWatcher = deps.createWatcher ?? createDirWatcher
  const byRoot = new Map<string, RootEntry>()
  // projectId -> the root it is registered under (for release()).
  const projectRoot = new Map<string, string>()
  // root -> consecutive failures and when the next attempt is allowed (see `arm`).
  const failures = new Map<string, { count: number; retryAt: number }>()
  const now = deps.now ?? Date.now
  let clock = 0
  const tick = () => ++clock
  const keyOf = (userId: string, projectId: string) => `${userId}:${projectId}`

  const publishChange = (
    entry: RootEntry,
    dirs: string[] | null,
    changes: FsChange[] | null,
    live?: boolean,
  ) => {
    deps.onRootChanged?.(entry.root, changes)
    for (const { userId, projectId } of entry.projects.values()) {
      deps.stream.publish(userId, projectId, {
        type: 'fs.changed',
        projectId,
        // Empty array IS the wire form of a coarse "reload everything visible" signal.
        paths: dirs ?? [],
        ...(changes ? { changedPaths: changes.map((change) => change.path) } : {}),
        ...(live === undefined ? {} : { live }),
      })
    }
  }

  /**
   * Remove a project from one root's set, closing that root's watcher when it was the
   * last one. Shared by `release` and by `arm`'s re-bind below — a project that MOVES
   * must leave the root it came from, which is the whole reason this is a function and
   * not inline in `release`.
   */
  const detach = (root: string, projectId: string) => {
    const entry = byRoot.get(root)
    if (!entry) return
    for (const [key, s] of entry.projects) if (s.projectId === projectId) entry.projects.delete(key)
    if (entry.projects.size === 0) dropRoot(root)
  }

  const dropRoot = (root: string) => {
    const entry = byRoot.get(root)
    if (!entry) return
    entry.handle.close()
    for (const { projectId } of entry.projects.values()) {
      if (projectRoot.get(projectId) === root) projectRoot.delete(projectId)
    }
    byRoot.delete(root)
  }

  const evictIfNeeded = () => {
    while (byRoot.size > maxRoots) {
      let oldest: RootEntry | null = null
      for (const e of byRoot.values()) if (!oldest || e.lastTouch < oldest.lastTouch) oldest = e
      if (!oldest) break
      publishChange(oldest, null, null, false)
      dropRoot(oldest.root)
    }
  }

  /**
   * A watcher that failed after it was live (the backend's runtime error, a root that went away)
   * may have missed changes, and the projects on it would otherwise keep showing that stale tree
   * with nothing left to correct it. So the projects get ONE coarse "reload what you have open"
   * signal — the client re-lists, and a listing re-arms (`arm`, subject to the backoff below).
   */
  const failRoot = (root: string) => {
    const previous = failures.get(root)?.count ?? 0
    const delay = backoffMs(previous, { baseMs: RETRY_BASE_MS, maxMs: RETRY_MAX_MS })
    failures.set(root, { count: previous + 1, retryAt: now() + delay })
    const entry = byRoot.get(root)
    if (!entry) return
    publishChange(entry, null, null, false)
    dropRoot(root)
  }

  return {
    /**
     * Arm a live recursive watcher for a project's folder (idempotent) and answer whether the
     * project's tree is LIVE — the UI offers a manual Refresh only when it is not. Called on
     * every listing: re-arming bumps recency, attaches the project to a shared root, and is how
     * a watcher lost to a server restart, LRU eviction or a failure comes back without anyone
     * pressing Refresh. `false` for a project that cannot be watched, and while a failed root waits out its
     * backoff (a persistent failure such as inotify ENOSPC must not turn every listing into a
     * new failing watcher).
     */
    async arm(userId: string, projectId: string): Promise<boolean> {
      let resolved: { root: string; local: boolean } | null
      try {
        resolved = await deps.resolveRoot(userId, projectId)
      } catch {
        return false
      }
      if (!resolved || !resolved.local) return false
      const { root } = resolved

      // A project's root is NOT fixed — it moves when the project does, and
      // `arm` re-runs on every tree listing.
      // Re-binding used to add the project to the NEW root and overwrite `projectRoot`
      // while leaving it in the OLD root's set, which nothing could then remove:
      // `release` only ever looks at the CURRENT binding. Two consequences, and the
      // second is the one users feel: the abandoned root never reached zero projects,
      // so its watcher lived on until LRU eviction — and it kept publishing
      // `fs.changed` to this project, so edits in the directory the project had LEFT
      // reloaded its tree. (`dropRoot` already guards `projectRoot.get(id) === root`
      // for exactly this reason; the move itself just never detached.)

      const previous = projectRoot.get(projectId)
      if (previous && previous !== root) detach(previous, projectId)

      const existing = byRoot.get(root)
      if (existing) {
        existing.projects.set(keyOf(userId, projectId), { userId, projectId })
        existing.lastTouch = tick()
        projectRoot.set(projectId, root)
        return true
      }

      const failed = failures.get(root)
      if (failed && now() < failed.retryAt) return false

      // A factory may report failure synchronously (no addon for this platform) — before the
      // entry below exists. Registering it anyway would leave a dead watcher that every later
      // `arm` takes for a live one, so the root would never be retried.
      let failedDuringCreate = false
      let handle: DirWatcherHandle
      try {
        handle = makeWatcher(
          root,
          (dirs, changes) => {
            failures.delete(root) // it delivered: the backend is healthy again
            const entry = byRoot.get(root)
            if (entry) publishChange(entry, dirs, changes ?? null)
          },
          {
            onError: () => {
              if (byRoot.has(root)) failRoot(root)
              else failedDuringCreate = true
            },
          },
        )
      } catch {
        failedDuringCreate = true
        handle = { close() {} }
      }
      if (failedDuringCreate) {
        handle.close()
        failRoot(root)
        return false
      }
      byRoot.set(root, {
        root,
        handle,
        projects: new Map([[keyOf(userId, projectId), { userId, projectId }]]),
        lastTouch: tick(),
      })
      projectRoot.set(projectId, root)
      evictIfNeeded()
      return true
    },

    /**
     * Detach a project (e.g. it was deleted); closes the watcher when its last
     * project leaves. Safe to call for an unwatched project.
     */
    release(projectId: string): void {
      const root = projectRoot.get(projectId)
      if (!root) return
      projectRoot.delete(projectId)
      detach(root, projectId)
    },

    /** Close every watcher (server shutdown / test teardown). */
    closeAll(): void {
      for (const root of byRoot.keys()) dropRoot(root)
    },

    /** Number of live root watchers (tests/observability). */
    size(): number {
      return byRoot.size
    },
  }
}
