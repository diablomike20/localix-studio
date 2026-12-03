import { useEffect } from 'react'

import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle'
import { subscribeRevealInTree } from '@/shared/lib/explorerBus'
import { publishPageProject } from '@/shared/lib/pageProject'
import { subscribeSidebarSection } from '@/shared/lib/sidebarSectionBus'
import { useGridInspectorBus, useGridProjectSync } from '@/widgets/editor-grid'
import { useMenuCommands } from './useMenuCommands'
import { useTerminalBusWiring } from './useTerminalBusWiring'

/** The page-level wiring of the workbench for the project it shows. */
export function useWorkspaceBuses({
  projectId,
  projectName,
  switchSection,
  setSidebarOpen,
}: {
  projectId: string | null
  projectName: string | null
  switchSection: (id: string | null) => void
  setSidebarOpen: (open: boolean) => void
}): void {
  // Every inspector open-request (file, diff, preview, work item) becomes a grid work item.
  useGridInspectorBus()
  // The project drives the editor grid's scope: its tabs are that project's.
  useGridProjectSync(projectId)
  // "Reveal in Tree" surfaces the Explorer, which reveals the active file.
  useEffect(() => subscribeRevealInTree(() => switchSection('files')), [switchSection])
  // A sibling slice opens a named sidebar section without importing the page or the router.
  useEffect(
    () =>
      subscribeSidebarSection((id) => {
        switchSection(id)
        setSidebarOpen(true)
      }),
    [switchSection, setSidebarOpen],
  )
  useDocumentTitle({ title: projectName })
  useEffect(() => publishPageProject(projectId), [projectId])
}

export function useMenuTerminalBuses({
  projectId,
  switchSection,
  setSidebarOpen,
  addProjectFolder,
  setCommandPalette,
  closeFocusedTab,
  toggleSidebar,
  openTerminalTab,
}: {
  projectId: string | null
  switchSection: (id: string | null) => void
  setSidebarOpen: (open: boolean) => void
  addProjectFolder: () => void | Promise<unknown>
  setCommandPalette: (open: boolean) => void
  closeFocusedTab: () => void
  toggleSidebar: () => void
  openTerminalTab: () => void
}): void {
  useMenuCommands({
    projectId,
    addProjectFolder,
    switchSection,
    setSidebarOpen,
    setCommandPalette,
    closeEditor: closeFocusedTab,
    toggleSidebar,
    openTerminalTab,
  })
  useTerminalBusWiring({ projectId })
}
