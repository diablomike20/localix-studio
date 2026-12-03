import { useLayoutEffect, useRef } from 'react'
import { useGridStore, GLOBAL_SCOPE } from '@/entities/workspace-grid/model'

type GridProjectBridge = Pick<
  ReturnType<typeof useGridStore.getState>,
  'items' | 'setActiveScope' | 'openChat'
>

/**
 * Shows the project the page addresses: its tabs become the visible scope. The first time a
 * project is shown in this window with no chat tab of its own, its chat opens, so a window always
 * starts with a chat; a chat the person closed after that stays closed.
 */
export function syncGridProject(
  grid: GridProjectBridge,
  projectId: string | null,
  seededFor: string | null,
): string | null {
  if (!projectId) {
    grid.setActiveScope(GLOBAL_SCOPE)
    return null
  }
  if (seededFor !== projectId) {
    const hasChat = Object.values(grid.items).some(
      (item) => item.kind === 'chat' && item.scope === projectId,
    )
    if (!hasChat) grid.openChat(projectId)
  }
  grid.setActiveScope(projectId)
  return projectId
}

export function useGridProjectSync(projectId: string | null): void {
  const seededFor = useRef<string | null>(null)
  // Before paint: the previous project's tabs must not show for a frame.
  useLayoutEffect(() => {
    seededFor.current = syncGridProject(useGridStore.getState(), projectId, seededFor.current)
  }, [projectId])
}
