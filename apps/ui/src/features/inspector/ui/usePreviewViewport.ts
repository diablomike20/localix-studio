import { useCallback, useEffect, useState } from 'react'
import { previewHostKey, usePreviewHosts } from '../model/previewHosts'
import { usePreviewStore } from '../model/previewStore'
import {
  PREVIEW_VIEWPORT_FILL,
  isFixedViewport,
  type PreviewViewportPreset,
} from '../model/previewViewportPresets'

/** Manual controls and agent commands must size the same frame and remember the
 * same dimensions when its owning conversation is hidden and shown again. */
export function usePreviewViewport({
  projectId,
  previewId,
  initialViewport,
  backgroundHost,
  active,
}: {
  projectId: string | null
  previewId?: string
  initialViewport?: { width: number; height: number } | null
  backgroundHost: boolean
  active: boolean
}) {
  useEffect(() => {
    if (!backgroundHost && active && projectId && previewId)
      return usePreviewHosts.getState().attach(previewHostKey(projectId, previewId))
  }, [backgroundHost, active, projectId, previewId])
  useEffect(() => {
    if (backgroundHost || !active || !projectId || !previewId) return
    const store = usePreviewStore.getState()
    const entry = store.previewTabsByProject[projectId]?.find((tab) => tab.previewId === previewId)
    if (entry && !entry.userOpened)
      store.recordPreview(projectId, { ...entry, background: false, userOpened: true })
  }, [backgroundHost, active, projectId, previewId])
  const [viewport, setViewport] = useState<PreviewViewportPreset>(
    initialViewport ? { label: 'Custom', ...initialViewport } : PREVIEW_VIEWPORT_FILL,
  )
  // The warm foreground pane can be hidden while a background command resizes
  // its replacement host. On reveal, reflect the remembered dimensions as well.
  // Reconciled while rendering, whenever the pane is revealed or the remembered dimensions change.
  const [reconciledFor, setReconciledFor] = useState({ active, initialViewport })
  if (reconciledFor.active !== active || reconciledFor.initialViewport !== initialViewport) {
    setReconciledFor({ active, initialViewport })
    if (active)
      setViewport((previous) =>
        previous.width === (initialViewport?.width ?? null) &&
        previous.height === (initialViewport?.height ?? null)
          ? previous
          : initialViewport
            ? { label: 'Custom', ...initialViewport }
            : PREVIEW_VIEWPORT_FILL,
      )
  }
  const changeViewport = useCallback(
    (next: PreviewViewportPreset) => {
      setViewport(next)
      // Remembered on the tab, in the strip of the project that owns it; a frame with no
      // project has no strip to remember it in.
      if (projectId && previewId)
        usePreviewStore
          .getState()
          .setPreviewViewport(
            projectId,
            previewId,
            isFixedViewport(next) ? { width: next.width!, height: next.height! } : null,
          )
    },
    [projectId, previewId],
  )
  return { viewport, fixedViewport: isFixedViewport(viewport), changeViewport }
}
