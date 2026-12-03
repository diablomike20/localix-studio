import type { MiniAppWorkspaceSnapshot } from '@localixai/mini-app-sdk/ui'
import {
  bindMiniAppUiComponents,
  bindMiniAppUiRuntime,
  bindMiniAppUiToast,
  bindMiniAppUiTransport,
} from '@localixai/mini-app-sdk/ui'

import { createMiniAppFilesRuntime } from './miniAppRuntimeFiles'
import { miniAppUiComponents } from './miniAppUiComponents'
import { backendClient } from '@/shared/api/client'
import { eventSocket } from '@/shared/api/eventSocket'
import { API_BASE_URL, apiFetch } from '@/shared/api/internal'
import { projectsApi } from '@/shared/api/projects-client'
import { secretsApi } from '@/shared/api/secretsApi'
import {
  inspector,
  type DiffProvenanceRequest,
  type OpenDiffRequest,
} from '@/shared/lib/inspectorBus'
import { toast } from '@/shared/lib/notify'
import { platformCapabilities } from '@/shared/lib/platformCapabilities'
import { openSidebarSection } from '@/shared/lib/sidebarSectionBus'
import { terminal } from '@/shared/lib/terminalBus'
import { useProjectStore } from '@/entities/project'
import { focusedVisibleTabId, useGridStore } from '@/entities/workspace-grid/model'
import { assertMiniAppOwnedWorkItemInstance } from '@/shared/contrib/uiContrib'
import { createMiniAppToast } from '@/shared/contrib/miniAppToast'
import { openFileInGrid } from '@/shared/lib/recentFiles'

// Composition root for the public mini app UI SDK. Mini apps depend only on SDK
// capabilities; the application owns the concrete stores, clients, and buses
// that implement them.
bindMiniAppUiComponents(miniAppUiComponents)
// Wrapped, not the host's own: every mini app shares this one surface, and the wrapper is what
// names the calling mini app on each row instead of filing it as "System" (see `miniAppToast.ts`).
bindMiniAppUiToast(createMiniAppToast(toast))
bindMiniAppUiTransport({
  request: (path, init) => apiFetch(`${API_BASE_URL}${path}`, init),
  url: (path) => `${API_BASE_URL}${path}`,
})

/**
 * The workspace snapshot, CACHED by identity.
 *
 * `useSyncExternalStore` compares snapshots by reference and re-renders until two consecutive reads
 * match. This built a fresh object literal every call, so the moment anything subscribed through a
 * hook the comparison never settled and React aborted the render — the whole route fell to its
 * error boundary. Nothing subscribed before `useMiniAppWorkspace` existed, which is why an unstable
 * snapshot sat here harmlessly.
 *
 * Rebuilt only when one of its inputs actually changes; `items` is already a stable reference from
 * the store, so the check is two comparisons, not a deep equality.
 */
let cachedSnapshot: MiniAppWorkspaceSnapshot | null = null

function workspaceSnapshot(): MiniAppWorkspaceSnapshot {
  const state = useGridStore.getState()
  const focusedId = focusedVisibleTabId(state)
  if (
    !cachedSnapshot ||
    cachedSnapshot.items !== state.items ||
    cachedSnapshot.focusedId !== focusedId
  ) {
    cachedSnapshot = { items: state.items, focusedId }
  }
  return cachedSnapshot
}

bindMiniAppUiRuntime({
  workspace: {
    openWorkItem: (request) => {
      assertMiniAppOwnedWorkItemInstance(request)
      inspector.openWorkItem(request)
    },
    // The native "jump to source" door: a file in the code editor at an exact line and column, the
    // same way core's own diagnostics and search results open one.
    openFile: (request) => openFileInGrid(request),
    // `provenance` / `staging` arrive opaque from the mini app and are handed to the slots that own
    // them, so the seam never learns a source-control vocabulary.
    openDiff: ({ provenance, staging, ...rest }) =>
      inspector.openDiff({
        ...rest,
        ...(provenance ? { provenance: provenance as DiffProvenanceRequest } : {}),
        ...(staging ? { staging: staging as OpenDiffRequest['staging'] } : {}),
      }),
    closeWorkItems: (prefix, options) => inspector.closeWorkItems(prefix, options),
    focusWorkItem: (id) => inspector.focusWorkItem(id),
    openSidebarSection,
    getSnapshot: () => workspaceSnapshot(),
    subscribe: (listener) => useGridStore.subscribe(listener),
  },
  terminal: {
    openPanel: (projectId) => inspector.openTerminal(projectId),
    // Paste, don't execute: `terminal.run` strips a trailing newline, so a mini app cannot run a
    // command on the person's behalf.
    paste: ({ projectId, command }) => terminal.run({ projectId, command }),
    openJob: (request) => terminal.openJob(request),
    spawnCommand: async ({ projectId, command, title }) => {
      // The project is what gives the PTY a directory.
      const result = await backendClient.spawnTerminalCommand({ command, projectId })
      terminal.openJob({ terminalId: result.terminalId, projectId, title })
      return result
    },
  },
  files: createMiniAppFilesRuntime(),
  secrets: {
    listReferences: async () =>
      (await secretsApi.list())
        .filter((secret) => secret.reference !== null)
        .map((secret) => ({
          key: secret.key,
          label: secret.label || secret.key,
          reference: secret.reference!,
        })),
    set: async (request) => {
      await secretsApi.set(request)
    },
  },
  realtime: {
    onFrame: (tag, handler) => eventSocket.onFrame(tag, handler),
    onReconnect: (handler) => eventSocket.onReconnect(handler),
    onDisconnect: (handler) => eventSocket.onDisconnect(handler),
    request: (payload, options) => eventSocket.request(payload, options),
  },
  projects: {
    resolvePath: async (path) => {
      const result = await projectsApi.resolveProjectByPath(path)
      return { id: result.project.id }
    },
    refresh: () => useProjectStore.getState().loadProjects(),
  },
  clipboard: {
    writeText: (text) => platformCapabilities().clipboard.writeText(text),
  },
  external: {
    open: (url, systemBrowser) => platformCapabilities().external.open(url, systemBrowser),
  },
})
