import { backendClient } from '@/shared/api/client'
import { resourceSync } from '@/shared/api/resourceSync'
import { startResourceSyncTransport } from '@/shared/api/resourceSyncTransport'
import { eventSocket } from '@/shared/api/eventSocket'
import { applyLspDiagnostics, applyLspServers, useProjectStore } from '@/entities/project'
import { publishFsChange } from '@/shared/lib/fsChangeBus'
import { useSettingsStore } from '@/shared/lib/user-settings/settingsStore'
import { startMiniAppContribSync } from '@/shared/contrib/enabledMiniApps'
import { inspector } from '@/shared/lib/inspectorBus'

/** App composition owns adapters. Shared transport/scheduler never imports feature stores. */
export function startWorkspaceResourceSync(): () => void {
  let stopCapabilities: (() => void) | undefined
  const stops = [
    resourceSync.register('projects', {
      read: (signal) => backendClient.listProjects(signal),
      apply: (projects) => {
        const before = useProjectStore.getState()
        // A project that left the list was deleted: its tabs and chats close with it.
        if (before.projectsLoaded) {
          const kept = new Set(projects.map((project) => project.id))
          for (const project of before.projects)
            if (!kept.has(project.id)) inspector.closeProject(project.id)
        }
        before.applyProjects(projects)
      },
      onError: (error) => console.warn('[realtime] project sync failed', error),
    }),
    // A watched project's file changes reach the tree, the editors and the mini apps; its
    // language servers' answers reach the Problems tab and the editors.
    eventSocket.onWorkspaceEvent((_projectId, event) => {
      if (event.type === 'fs.changed') publishFsChange(event)
      else if (event.type === 'lsp.diagnostics')
        applyLspDiagnostics(event.projectId, event.file, event.diagnostics)
      else if (event.type === 'lsp.status') applyLspServers(event.projectId, event.servers)
    }),
    resourceSync.register('profile', {
      read: async (signal) => {
        const state = useSettingsStore.getState()
        // Join startup's precedence barrier, then read again to close events received while
        // that initial request was in flight. Returning early would lose those invalidations.
        if (!state.synced && !(await state.loadFromBackend())) {
          throw new Error('Profile bootstrap has not completed')
        }
        signal.throwIfAborted()
        await useSettingsStore.getState().flushIfPending()
        signal.throwIfAborted()
        return backendClient.getUserProfile(signal)
      },
      apply: (profile) => {
        useSettingsStore.getState().applyBackendProfile(profile)
      },
      onError: (error) => console.warn('[realtime] profile sync failed', error),
    }),
    resourceSync.subscribe('capabilities', () => {
      stopCapabilities?.()
      stopCapabilities = startMiniAppContribSync()
    }),
    startResourceSyncTransport(),
  ]
  return () => {
    for (const stop of stops) stop()
    stopCapabilities?.()
  }
}
