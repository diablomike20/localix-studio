import { usePreviewStore } from '../model/previewStore'
import { previewHostKey, usePreviewHosts } from '../model/previewHosts'
import type { PreviewEntry, PreviewsByProject } from '../model/preview'
import { PreviewTab } from './PreviewTab'
import { hostsInFrame } from '../model/browserUrl'
import { useNativePageSync } from './useNativePageSync'

interface BackgroundPreviewHost {
  projectId: string
  entry: PreviewEntry
  key: string
}

/** Every live preview off screen needs a host, or its page is lost. */
export function selectBackgroundPreviewHosts(
  tabs: PreviewsByProject,
  live: Record<string, boolean>,
  foreground: Record<string, number>,
): BackgroundPreviewHost[] {
  return Object.entries(tabs)
    .flatMap(([projectId, entries]) =>
      entries.map((entry) => ({
        projectId,
        entry,
        key: previewHostKey(projectId, entry.previewId),
      })),
    )
    .filter(({ key, entry }) => hostsInFrame(entry) && live[key] && !foreground[key])
}

/** Host the previews revealed off screen, independently of the panel on screen. */
export default function BackgroundPreviews() {
  const tabs = usePreviewStore((s) => s.previewTabsByProject)
  useNativePageSync()
  const live = usePreviewHosts((s) => s.live)
  const foreground = usePreviewHosts((s) => s.foreground)
  const hosts = selectBackgroundPreviewHosts(tabs, live, foreground)
  return (
    <>
      {hosts.map(({ projectId, entry, key }) => (
        <div
          key={key}
          aria-hidden="true"
          style={{
            position: 'fixed',
            display: 'flex',
            left: -10000,
            top: 0,
            width: 1280,
            height: 800,
            pointerEvents: 'none',
          }}
        >
          <PreviewTab key={entry.version} {...entry} projectId={projectId} backgroundHost />
        </div>
      ))}
    </>
  )
}
