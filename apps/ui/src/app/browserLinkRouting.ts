import { useProjectStore } from '@/entities/project'
import { usePreviewStore } from '@/features/inspector/model/previewStore'
import { registerAppBrowserOpener } from '@/shared/lib/externalLink'
import { inspector, isInspectorReady } from '@/shared/lib/inspectorBus'

/** Bind shared link routing to the active project's Browser workspace. */
export function startBrowserLinkRouting(): () => void {
  return registerAppBrowserOpener((url) => {
    const projectId = useProjectStore.getState().activeProjectId
    // Before a project is chosen there is no workspace to host a Browser tab.
    if (!projectId || !isInspectorReady()) return false
    const previewId = usePreviewStore.getState().openBrowserTab(projectId, url)
    inspector.openPreview({ projectId, previewId, url, version: 0 })
    return true
  })
}
