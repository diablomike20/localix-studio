import { useCallback, useEffect, type RefObject } from 'react'

import { useGridStore } from '@/entities/workspace-grid/model'
import { subscribeMenuCommands } from '@/shared/lib/menuBus'
import { subscribeProjectSwitcher } from '@/shared/lib/projectSwitcherBus'
import { requireProject } from '@/shared/lib/pageProject'
import { useWorkspacePalette } from './useWorkspacePalette'

interface NewChatActionOptions {
  /** The project the page shows: a new chat starts in its folder. */
  projectId: string | null
  isMobile: boolean
  setSidebarOpen: (open: boolean) => void
  startNewChatRef: RefObject<() => void>
  enabledMiniAppNames: Set<string> | null
  thirdPartyViewsVersion: number
  switchSection: (id: string | null) => void
  openProblems: () => void
  setGlobalSearch: (open: boolean) => void
  setQuickOpen: (open: boolean) => void
  setGoToSymbol: (open: boolean) => void
  setWorkspaceSymbols: (open: boolean) => void
  setProjectSwitcher: (open: boolean) => void
  openTerminalTab: () => void
  toggleSidebar: () => void
  toggleMaximizeFocused: () => void
  focusAdjacentGroup: (direction: 1 | -1) => void
  cycleFocusedTab: (direction: 1 | -1) => void
  reopenClosedTab: () => void
}

/**
 * New chat: another chat tab beside the open ones. Each tab is its own localixd conversation,
 * started from the shared chat's home in the project's folder.
 */
export function useNewChatAction(options: NewChatActionOptions) {
  const { projectId, isMobile, setSidebarOpen, startNewChatRef, setProjectSwitcher } = options
  const startNewChat = useCallback(() => {
    const project = requireProject(projectId)
    if (!project) return
    if (isMobile) setSidebarOpen(false)
    useGridStore.getState().openChat(project, { fresh: true })
  }, [projectId, isMobile, setSidebarOpen])
  useEffect(() => {
    startNewChatRef.current = startNewChat
  }, [startNewChat, startNewChatRef])

  // File ▸ New Chat and the menu-bar item (desktop shell, `lib.rs`) do what the button does.
  useEffect(
    () =>
      subscribeMenuCommands((command) => {
        if (command === 'new_chat') startNewChat()
      }),
    [startNewChat],
  )
  useEffect(() => subscribeProjectSwitcher(() => setProjectSwitcher(true)), [setProjectSwitcher])

  const paletteCommands = useWorkspacePalette({ ...options, startNewChat })
  return { paletteCommands, startNewChat }
}
