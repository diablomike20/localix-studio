import { useRef } from 'react'
import { SquarePen } from 'lucide-react'
import { IconButton } from '@localixai/kit/icon-button'
import { CMD, useChordHint } from '@/shared/lib/keybindings'

import { ProjectBreadcrumb, useProjectStore } from '@/entities/project'
import { ProjectSurface } from '@/shared/contrib/projectSurfaces'
import { BreadcrumbTrailingActions } from './BreadcrumbTrailingActions'
import { useElementWidth } from '@localixai/kit/lib'

/**
 * macOS-desktop titlebar chrome. Fills the drag strip next to the traffic lights
 * with the project breadcrumb, followed by what mini apps put on `breadcrumb.trailing`.
 * Workspace utilities stay in the right-hand quick-access cluster, away from the native window
 * controls.
 *
 * It also owns the one MEASUREMENT this strip's adaptive halves run on. The row's width is the
 * only input neither half can distort: the breadcrumb's column is `minmax(0,1fr)` (it takes the
 * remainder) and the action cluster's is intrinsic (it takes what it asks for), so a cluster that
 * measured itself to decide how many glyphs to show would be reading back its own answer. Measured
 * once, here, and handed down.
 */
export function TitlebarContent({ app }: { app?: { name: string; onNewChat: () => void } } = {}) {
  const rowRef = useRef<HTMLDivElement>(null)
  const titlebarWidth = useElementWidth(rowRef)
  const hint = useChordHint()
  const projectId = useProjectStore((s) => s.activeProjectId)

  // A standalone app (`shared/lib/standaloneApp.ts`): its name is the path, and New chat is the one
  // way in to a new chat there, since the app has no rail or sidebar.
  if (app) {
    return (
      <div data-tauri-drag-region className="flex min-w-0 flex-1 items-center gap-2">
        <ProjectBreadcrumb app={app} />
        <IconButton
          size="sm"
          className="ml-auto shrink-0"
          aria-label="New chat"
          tooltip={hint('New chat', CMD.newChat)}
          tooltipSide="bottom"
          onClick={() => app.onNewChat()}
        >
          <SquarePen />
        </IconButton>
      </div>
    )
  }

  return (
    <div
      ref={rowRef}
      data-tauri-drag-region
      className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
    >
      <div className="flex min-w-0 items-center gap-1">
        <ProjectBreadcrumb />
        {projectId && <ProjectSurface surface="breadcrumb.trailing" projectId={projectId} />}
      </div>
      {/* Workspace quick-access occupies the grid's intrinsic trailing column; the breadcrumb's
          minmax(0,1fr) column truncates before a long project name can crowd these actions. */}
      <BreadcrumbTrailingActions titlebarWidth={titlebarWidth} />
    </div>
  )
}
