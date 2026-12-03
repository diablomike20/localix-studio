/**
 * THE RUNTIME INTERFACE — the doors a host must implement for mini app UI.
 *
 * Its payload types live beside it in `runtime-payloads.ts`: adding a door is a change the host
 * has to answer, while a payload shape usually is not, and reviewing one should not mean
 * scrolling the other. Both are re-exported from `./ui/runtime`.
 */
export * from './runtime-payloads'
import type {
  MiniAppFileContent,
  MiniAppOpenDiffRequest,
  MiniAppOpenFileRequest,
  MiniAppSecretReference,
  MiniAppWorkItemRequest,
  MiniAppWorkspaceSnapshot,
  MiniAppWorkspaceWatchHandlers,
} from './runtime-payloads'

export interface MiniAppUiRuntime {
  workspace: {
    openWorkItem(request: MiniAppWorkItemRequest): void
    /** Open a file in the host editor at an exact line/column — the native "jump to source" door. */
    openFile(request: MiniAppOpenFileRequest): void
    /** Open a computed patch in the host's diff viewer. */
    openDiff(request: MiniAppOpenDiffRequest): void
    /**
     * Close every tab of this mini app's whose id is `prefix` or a `prefix:` child. A
     * project-scoped tab carries its project in its id, so say which projects the close reaches:
     * `project` closes that project's tabs only (the same card id in another project is a
     * different tab); `everyProject` closes them in every project — for something app-wide that
     * went away, like a removed connection.
     */
    closeWorkItems(prefix: string, options?: { project?: string; everyProject?: boolean }): void
    focusWorkItem(id: string): void
    openSidebarSection(sectionId: string | null): void
    getSnapshot(): MiniAppWorkspaceSnapshot
    subscribe(listener: () => void): () => void
  }
  // Every terminal belongs to a project: its PTY runs in that project's directory and its tab
  // lives in that project's workbench.
  terminal: {
    /** Open (or focus) a project's terminal, without running anything. */
    openPanel(projectId: string): void
    /**
     * PASTE a command onto the prompt of a project's terminal — the host opens one if that project
     * has none and strips any trailing newline. Deliberately not `spawnCommand`: the person reviews
     * the line and presses Enter, so a mini app can offer a command without executing on their
     * behalf.
     */
    paste(request: { projectId: string; command: string }): void
    openJob(request: { terminalId: string; projectId: string; title?: string }): void
    spawnCommand(request: {
      command: string
      projectId: string
      title?: string
    }): Promise<{ terminalId: string }>
  }
  files: {
    /**
     * Announce that these paths changed on disk, so open editors reload them.
     *
     * A mini app that writes through git — staging a hunk, discarding a change — moves files the
     * editor is already showing, and without this the buffer keeps the stale text until the person
     * switches tabs.
     */
    announceReloaded(paths: readonly string[]): void
    saveBlob(filename: string, blob: Blob): Promise<void> | void
    download(path: string, filename: string): Promise<void>
    /**
     * Native file picker. `extensions` (lower-case, no dot) is a HINT for the
     * dialog's own filter — hosts without a native dialog ignore it, and a user
     * can always reach a path another way, so callers must still validate what
     * comes back.
     */
    pickFiles(options?: { extensions?: readonly string[] }): Promise<string[]>
    /**
     * The real filesystem paths of files dropped from the operating system, in `files` order,
     * when the host knows them (the desktop app); `null` elsewhere. It does nothing with them — a
     * dropped folder is not opened as a project — so a surface that only REFERENCES paths (a board)
     * can take them as they are.
     */
    droppedPaths(files: readonly File[]): Promise<{ path: string; isDir: boolean }[] | null>
    read(
      projectId: string,
      path: string,
      options?: { full?: boolean; knownHash?: string; signal?: AbortSignal },
    ): Promise<MiniAppFileContent>
    /**
     * The raw on-disk change feed of ONE project's directory, armed for as long as it is held.
     *
     * A host door rather than a bridge message: the sandboxed iframe tier never receives file
     * paths (the bridge carries no host pushes), while native workbench UI already runs with the
     * consent of a native backend. Mini apps call {@link miniAppFiles.watchWorkspace}, which
     * coalesces this feed; the host only filters by project and reports liveness.
     */
    watchWorkspace(projectId: string, handlers: MiniAppWorkspaceWatchHandlers): () => void
  }
  secrets: {
    listReferences(): Promise<MiniAppSecretReference[]>
    set(request: { key: string; value: string }): Promise<void>
  }
  realtime: {
    onFrame(tag: string, handler: (json: string) => void): () => void
    onReconnect(handler: () => void): () => void
    onDisconnect(handler: () => void): () => void
    request(
      payload: Record<string, unknown>,
      options?: { signal?: AbortSignal; timeoutMs?: number },
    ): Promise<unknown>
  }
  projects: {
    resolvePath(path: string): Promise<{ id: string }>
    refresh(): Promise<void>
  }
  clipboard: {
    writeText(text: string): Promise<boolean>
  }
  external: {
    /** Defaults to the app Browser; true requests the system browser (e.g. OAuth). */
    open(url: string, systemBrowser?: boolean): Promise<void> | void
  }
}
