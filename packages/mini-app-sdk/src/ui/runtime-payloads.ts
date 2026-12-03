/**
 * THE RUNTIME CONTRACT — every type crossing the mini app/host boundary at runtime.
 *
 * Split from `runtime.ts`, which had grown to hold both the vocabulary and the accessors that
 * speak it. They change for different reasons: a new door is a contract edit the host must
 * implement, while an accessor is mechanical forwarding. Keeping them in one file meant every
 * contract review also scrolled past four hundred lines of one-line delegations.
 *
 * `runtime.ts` re-exports all of this, so `@localixai/mini-app-sdk/ui/runtime` is unchanged.
 */
import type { WorkItemLike } from './contrib'

/** Open a file in the host's code editor, optionally at an exact position (like `code -g file:line:col`). */
/**
 * Open a DIFF in the host's viewer — the door beside {@link MiniAppOpenFileRequest} for a mini app
 * that computed a patch and wants the workbench's own diff surface to render it.
 *
 * `provenance` and `staging` are deliberately opaque: the mini app obtained them from its own
 * backend and hands them straight back, and the host renders them through the slot that owns each.
 * Typing them here would drag a source-control vocabulary into a seam every mini app shares.
 */
/**
 * Every workspace open names the project its tab belongs to — `useWorkItemProjectId()` in a tab,
 * the `projectId` prop of a project surface, the project a route or a tool call carries — so a
 * mini app tab never opens its file or diff in a project it does not belong to. The host refuses
 * an open that names none.
 */
export interface MiniAppOpenDiffRequest {
  /** The project whose workbench the diff tab opens in. */
  projectId: string
  /** Absolute path, or an identity string when `multiFile` is set. */
  path: string
  /** The unified diff text. */
  diff: string
  title?: string
  /** The file is gone — the viewer still shows its old contents but offers no "Open". */
  deleted?: boolean
  /** Agent auto-open: reuse the shared preview slot rather than piling a new tab. */
  ephemeral?: boolean
  /** A raw multi-file patch whose `path` is an identity, sectioned per file by the host. */
  multiFile?: boolean
  /** Absolute repo root, so a `multiFile` patch's relative paths can resolve to real files. */
  rootPath?: string
  /** `diff` stopped at the producer's read cap; the viewer labels it instead of passing it off
   *  as the whole change. */
  truncated?: boolean
  /** Header payload for the host's provenance slot. */
  provenance?: unknown
  /** Payload for the host's interactive-staging slot. */
  staging?: unknown
}

export interface MiniAppOpenFileRequest {
  /** The project whose workbench the file tab opens in. */
  projectId: string
  /** Absolute path of the file. */
  path: string
  /** 1-indexed line to reveal and place the cursor on. */
  line?: number
  /** 0-based character within the line. */
  column?: number
  /** 1-indexed end of a range to select instead of only placing the cursor. */
  endLine?: number
  /** 0-based end character of the selection. */
  endColumn?: number
  /**
   * Ask for the built-in CODE editor even when a mini app has registered an editor for this file
   * type.
   *
   * Needed because a registered editor otherwise wins silently: a mini app that owns `.foo` makes
   * every open of a `.foo` file render its own surface, so a caller whose whole intent is "show
   * me the text" — a board asking to open its own board file as code — had no way to say it and
   * got the mini app's canvas back instead. A one-off request: it does not change what the file
   * type opens with next time.
   */
  openWith?: 'builtin'
}

export interface MiniAppWorkItemRequest {
  workKind: string
  id: string
  title: string
  /** The project the tab belongs to. `null` only for a kind registered with `scope: 'global'` (an
   *  app-level surface that reads no project); the host refuses a project kind without one. */
  scope: string | null
  payload?: Record<string, unknown>
  ephemeral?: boolean
  replace?: boolean
}

/** Read-only workspace state exposed without leaking the host's store implementation. */
export interface MiniAppWorkspaceSnapshot {
  /** Open work items keyed by stable id. */
  items: Readonly<Record<string, WorkItemLike>>
  /**
   * The id of the work item the person is looking at, or null when none is.
   *
   * Without it a mini app can see WHAT is open but not WHICH is in front, so a launcher cannot say
   * "you are already here" — and the only way to learn it was the host's grid store.
   */
  focusedId: string | null
}

/** Vault metadata safe to expose to mini app UI. Secret values never cross this boundary. */
export interface MiniAppSecretReference {
  key: string
  label: string
  reference: string
}

/**
 * Files changed on disk under one project's directory, coalesced over a short window.
 *
 * `paths` are ABSOLUTE: each changed entry and the directory that holds it, as the host's watcher
 * reports them (`.git` included, its object store excluded). `null` is the coarse form — too many
 * changes to list, a watcher that restarted, a reconnect that may have missed some — and means
 * "anything may have changed; re-read what you show".
 */
export interface MiniAppWorkspaceChange {
  projectId: string
  paths: readonly string[] | null
}

/** What the host's raw workspace feed calls; {@link MiniAppWorkspaceChange} is built from it. */
export interface MiniAppWorkspaceWatchHandlers {
  /** One batch from the host watcher: absolute paths, or `null` for the coarse signal. */
  onChange(paths: readonly string[] | null): void
  /**
   * Whether disk changes reach this project on their own: false for a remote (ssh/docker) one or
   * a watcher in failure backoff. Called once the host has armed the watcher, and again whenever
   * that answer may have changed (a reconnect, a coarse signal).
   */
  onLive(live: boolean): void
}

export interface MiniAppFileContent {
  path: string
  content: string
  bytes: number
  truncated: boolean
  mimeType?: string
  encoding?: 'utf8' | 'base64'
  hash?: string
  unchanged?: true
}

/** Provider-owned node of the agnostic resource hierarchy. */
export interface MiniAppResourceNode {
  uri: string
  label: string
  detail?: string
  hasChildren: boolean
  icon?: string
  group?: string
  notice?: boolean
  navigationOnly?: boolean
  actions?: Array<{ id: string; label: string; kind: 'link' }>
}
