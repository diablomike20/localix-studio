/**
 * The `files` half of the mini app UI runtime — saving, downloading, picking and reading files,
 * plus announcing that paths changed on disk.
 *
 * Extracted from `miniAppRuntime.ts`, which is a composition root: it grew past the module size
 * limit because every new seam adds another block to one object literal. Splitting by AREA keeps
 * each block reviewable next to the host modules it wires, and the root stays a list of areas.
 */
import { publishFilesReloaded } from '@/shared/lib/fileReloadBus'
import { API_BASE_URL, apiFetch } from '@/shared/api/internal'
import { saveViaDesktop, webDownloadBlob } from '@/shared/lib/desktopSave'
import { desktopDroppedEntries } from '@/shared/lib/fileDropRouter'
import { backendClient } from '@/shared/api/client'
import { isDesktop } from '@localixai/kit/environment'
import { projectsApi } from '@/shared/api/projects-client'
import type { MiniAppUiRuntime, MiniAppWorkspaceWatchHandlers } from '@localixai/mini-app-sdk/ui'
import { onFsChange } from '@/shared/lib/fsChangeBus'
import { eventSocket } from '@/shared/api/eventSocket'

export function createMiniAppFilesRuntime(): MiniAppUiRuntime['files'] {
  return {
    announceReloaded: (paths) => publishFilesReloaded(paths),
    saveBlob: (filename, blob) => {
      if (!saveViaDesktop(filename, blob)) webDownloadBlob(filename, blob)
    },
    download: async (path, filename) => {
      const url = `${API_BASE_URL}${path}`
      if (isDesktop) {
        const blob = await (await apiFetch(url)).blob()
        if (saveViaDesktop(filename, blob)) return
      }
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      anchor.rel = 'noopener'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
    },
    pickFiles: (options) => projectsApi.pickFiles(options),
    droppedPaths: (files) => desktopDroppedEntries(files),
    read: (projectId, path, options) => backendClient.getFileContent(projectId, path, options),
    watchWorkspace: (projectId, handlers) => watchWorkspace(projectId, handlers),
  }
}

/**
 * One project's slice of the `fs.changed` relay, for a mini app that holds it.
 *
 * The API arms a project's watcher only when its tree is LISTED (`listDirectory`), so a mini app
 * whose project never opened the file tree would wait on a watcher nobody started; the root listing
 * here is that arm, and its `live` answer is the mini app's. Re-armed after a reconnect (the server
 * may have restarted and lost its watchers) and after a coarse signal (how a failing watcher asks
 * to be re-listed), and each of those is passed on coarse: changes may have been missed.
 *
 * The holder also WATCHES the project (`watchProject`): the server delivers `fs.changed` only to
 * connections watching that project, so a mini app surface in a project with no mounted tree
 * would be told it is live and then never hear a change.
 */
export function watchWorkspace(
  projectId: string,
  handlers: MiniAppWorkspaceWatchHandlers,
  deps: {
    listDirectory: (projectId: string) => Promise<{ live?: boolean }>
    onFsChange: typeof onFsChange
    onReconnect: (handler: () => void) => () => void
    onDisconnect?: (handler: () => void) => () => void
    watchProject: (projectId: string) => () => void
  } = {
    listDirectory: (id) => backendClient.listDirectory(id),
    onFsChange,
    onReconnect: (handler) => eventSocket.onReconnect(handler),
    onDisconnect: (handler) => eventSocket.onDisconnect(handler),
    watchProject: (id) => eventSocket.watchProject(id),
  },
): () => void {
  let closed = false
  const unwatch = deps.watchProject(projectId)
  let attempt = 0
  let connected = true
  const arm = () => {
    const ticket = ++attempt
    void deps.listDirectory(projectId).then(
      (listing) => {
        if (!closed && connected && ticket === attempt) handlers.onLive(listing.live === true)
      },
      () => {
        if (!closed && connected && ticket === attempt) handlers.onLive(false)
      },
    )
  }
  const offDisconnect = deps.onDisconnect?.(() => {
    connected = false
    attempt++
    handlers.onLive(false)
  })
  const offChange = deps.onFsChange((change) => {
    if (closed || change.projectId !== projectId) return
    const coarse = change.paths.length === 0
    handlers.onChange(change.changedPaths ?? (coarse ? null : change.paths))
    if (change.live === false) {
      attempt++
      handlers.onLive(false)
    } else if (coarse) arm()
  })
  const offReconnect = deps.onReconnect(() => {
    if (closed) return
    connected = true
    handlers.onChange(null)
    arm()
  })
  arm()
  return () => {
    closed = true
    offChange()
    offReconnect()
    offDisconnect?.()
    unwatch()
  }
}
