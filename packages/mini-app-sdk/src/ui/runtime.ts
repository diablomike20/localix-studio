/**
 * The host-bound runtime ACCESSORS — one delegating call each, over the contract in
 * `runtime-contracts.ts`. Re-exported here so the published `./ui/runtime` subpath keeps its whole
 * surface; import either file, they name the same things.
 */
export * from './runtime-contracts'
import type {
  MiniAppFileContent,
  MiniAppOpenDiffRequest,
  MiniAppOpenFileRequest,
  MiniAppSecretReference,
  MiniAppWorkItemRequest,
  MiniAppWorkspaceChange,
  MiniAppWorkspaceSnapshot,
  MiniAppUiRuntime,
} from './runtime-contracts'
import { RESERVED_FRAME_TAGS } from '../ws-frame-tags'
import { createWorkspaceChangeCoalescer } from './workspace-changes'

let runtime: MiniAppUiRuntime | null = null

/**
 * Bind the host runtime; the returned unbind RESTORES whatever was bound before.
 *
 * Clearing to null instead let one binding erase another it had shadowed: a test double bound
 * over the host runtime (which a module binds once, at first import) left nothing bound when it
 * unbound, and every later suite in the process met "not bound by the host". A binding is a
 * scope, so ending it returns to the enclosing one. An unbind of a binding already replaced by a
 * newer one changes nothing.
 */
export function bindMiniAppUiRuntime(next: MiniAppUiRuntime): () => void {
  const previous = runtime
  runtime = next
  return () => {
    if (runtime === next) runtime = previous
  }
}

function currentRuntime(): MiniAppUiRuntime {
  if (!runtime) throw new Error('Mini app UI runtime is not bound by the host')
  return runtime
}

function miniAppDownloadPath(path: string): string {
  if (!path.startsWith('/rpc/') || path.startsWith('//')) {
    throw new Error(`Mini app downloads must use a relative /rpc/* path: ${path}`)
  }
  return path
}

export const miniAppWorkspace = {
  openWorkItem: (request: MiniAppWorkItemRequest): void =>
    currentRuntime().workspace.openWorkItem(request),
  openFile: (request: MiniAppOpenFileRequest): void => currentRuntime().workspace.openFile(request),
  openDiff: (request: MiniAppOpenDiffRequest): void => currentRuntime().workspace.openDiff(request),
  closeWorkItems: (prefix: string, options?: { project?: string; everyProject?: boolean }): void =>
    currentRuntime().workspace.closeWorkItems(prefix, options),
  focusWorkItem: (id: string): void => currentRuntime().workspace.focusWorkItem(id),
  openSidebarSection: (sectionId: string | null): void =>
    currentRuntime().workspace.openSidebarSection(sectionId),
  getSnapshot: (): MiniAppWorkspaceSnapshot => currentRuntime().workspace.getSnapshot(),
  subscribe: (listener: () => void): (() => void) => currentRuntime().workspace.subscribe(listener),
}

export const miniAppTerminal = {
  openPanel: (projectId: string): void => currentRuntime().terminal.openPanel(projectId),
  paste: (request: { projectId: string; command: string }): void =>
    currentRuntime().terminal.paste(request),
  openJob: (request: { terminalId: string; projectId: string; title?: string }): void =>
    currentRuntime().terminal.openJob(request),
  spawnCommand: (request: {
    command: string
    projectId: string
    title?: string
  }): Promise<{ terminalId: string }> => currentRuntime().terminal.spawnCommand(request),
}

export const miniAppFiles = {
  announceReloaded: (paths: readonly string[]): void =>
    currentRuntime().files.announceReloaded(paths),
  saveBlob: (filename: string, blob: Blob): Promise<void> =>
    Promise.resolve(currentRuntime().files.saveBlob(filename, blob)),
  download: (path: string, filename: string): Promise<void> =>
    currentRuntime().files.download(miniAppDownloadPath(path), filename),
  pickFiles: (options?: { extensions?: readonly string[] }): Promise<string[]> =>
    currentRuntime().files.pickFiles(options),
  droppedPaths: (files: readonly File[]): Promise<{ path: string; isDir: boolean }[] | null> =>
    currentRuntime().files.droppedPaths(files),
  read: (
    projectId: string,
    path: string,
    options?: { full?: boolean; knownHash?: string; signal?: AbortSignal },
  ): Promise<MiniAppFileContent> => currentRuntime().files.read(projectId, path, options),
  /**
   * Hear about on-disk changes under one project's directory — a terminal `git switch`, an editor
   * save, an agent's write — instead of polling for them. Batches are coalesced over `windowMs`
   * (`workspace-changes.ts`); `onLive` says whether the signal reaches this project at all, so a
   * caller keeps a slow backstop poll and runs it fast only when it does not (a remote machine).
   * A host with no watcher answers `onLive(false)` and never calls `listener`. Returns the
   * unsubscribe.
   */
  watchWorkspace: (
    projectId: string,
    listener: (change: MiniAppWorkspaceChange) => void,
    options: { windowMs?: number; onLive?: (live: boolean) => void } = {},
  ): (() => void) => {
    const files: Partial<MiniAppUiRuntime['files']> | undefined = currentRuntime().files
    if (!files?.watchWorkspace) {
      options.onLive?.(false)
      return () => {}
    }
    const coalescer = createWorkspaceChangeCoalescer(projectId, listener, options.windowMs)
    const off = files.watchWorkspace(projectId, {
      onChange: (paths) => coalescer.push(paths),
      onLive: (live) => options.onLive?.(live),
    })
    return () => {
      coalescer.close()
      off()
    }
  },
}

export const miniAppSecrets = {
  listReferences: (): Promise<MiniAppSecretReference[]> =>
    currentRuntime().secrets.listReferences(),
  set: (request: { key: string; value: string }): Promise<void> =>
    currentRuntime().secrets.set(request),
}

function miniAppFrameTag(tag: string): string {
  if (!/^[a-z]$/.test(tag) || RESERVED_FRAME_TAGS.has(tag)) {
    throw new Error(`Mini app realtime frame tag must be one lowercase non-core character: ${tag}`)
  }
  return tag
}

export const miniAppRealtime = {
  onFrame: (tag: string, handler: (json: string) => void): (() => void) =>
    currentRuntime().realtime.onFrame(miniAppFrameTag(tag), handler),
  onReconnect: (handler: () => void): (() => void) =>
    currentRuntime().realtime.onReconnect(handler),
  onDisconnect: (handler: () => void): (() => void) =>
    currentRuntime().realtime.onDisconnect(handler),
  request: <T = unknown>(
    payload: Record<string, unknown>,
    options?: { signal?: AbortSignal; timeoutMs?: number },
  ): Promise<T> => currentRuntime().realtime.request(payload, options) as Promise<T>,
}

export const miniAppProjects = {
  resolvePath: (path: string): Promise<{ id: string }> =>
    currentRuntime().projects.resolvePath(path),
  refresh: (): Promise<void> => currentRuntime().projects.refresh(),
}

export const miniAppClipboard = {
  writeText: (text: string): Promise<boolean> => currentRuntime().clipboard.writeText(text),
}

function safeExternalUrl(value: string): string {
  const url = new URL(value)
  if (!['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)) {
    throw new Error(`Mini app external URLs must use http, https, mailto, or tel: ${url.protocol}`)
  }
  if ((url.protocol === 'http:' || url.protocol === 'https:') && !url.host) {
    throw new Error('Mini app browser URLs must include a host')
  }
  if ((url.protocol === 'mailto:' || url.protocol === 'tel:') && !url.pathname) {
    throw new Error(`Mini app ${url.protocol.slice(0, -1)} URLs must include a destination`)
  }
  return url.toString()
}

export const miniAppExternal = {
  open: (url: string, systemBrowser = false): Promise<void> =>
    Promise.resolve(currentRuntime().external.open(safeExternalUrl(url), systemBrowser)),
}
