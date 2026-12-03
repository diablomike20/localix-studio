import { useState, useEffect, useCallback, useMemo, useSyncExternalStore, Suspense } from 'react'
import { FolderTree } from 'lucide-react'
import { ConfirmDialog } from '@localixai/kit/confirm-dialog'
import { LoadingHint } from '@localixai/kit/empty-hint'

import { useProjectStore, useAddProjectFolder, ProjectSwitcher } from '@/entities/project'
import { useGridStore, hydrateGrid } from '@/entities/workspace-grid/model'
import { useDeadTerminalCleanup } from '@/features/terminal/model/useDeadTerminalCleanup'
import { discoverUi } from '@/shared/contrib/discover'
import { useIsMobile, isMobileViewport } from '@/shared/hooks/useIsMobile'
import { useRoutedNavigation } from '@/shared/hooks/useRoutedNavigation'
import { useSystemToggle } from '@/shared/hooks/useSystemToggle'
import { useUiNavigation } from '@/shared/hooks/useUiNavigation'
import { restartDesktopApp } from '@/shared/lib/desktopRestart'
import { lazyNamed } from '@/shared/lib/lazyNamed'
import { requireProject } from '@/shared/lib/pageProject'
import {
  runtimeStatus,
  subscribeRuntimeStatus,
  type RuntimeStatus,
} from '@/shared/lib/runtimeReady'
import { standaloneApp } from '@/shared/lib/standaloneApp'
import { tauriFrontendLog } from '@/shared/lib/tauri'
import { navigateUi } from '@/shared/lib/uiNavigation'
import { isSectionId } from '@/shared/routing/routes'
import { useTheme } from '@/shared/theme/useTheme'
import { GridView } from '@/widgets/editor-grid'
import { installBrowserPageOwnership } from '@/widgets/editor-grid/model/browserPageOwnership'
import { installBrowserPageWindowTransfers } from '@/widgets/editor-grid/model/browserPageWindowTransfer'
import { installWorkspaceDragPreviews } from '@/widgets/editor-grid/model/workspaceDragPreviews'
import { useWorkspaceTabTransfer } from '@/widgets/editor-grid/model/useWorkspaceTabTransfer'
import { StatusBar } from '@/widgets/workbench-chrome'
import { WorkspaceShell } from '@/widgets/workspace-shell'
import { initialSidebarOpen, rememberSidebarOpen } from '../model/sidebarOpenState'
import { useEditorGridCommands } from '../model/useEditorGridCommands'
import {
  useMiniAppContributions,
  useMiniAppContributionsSync,
} from '../model/useMiniAppContributions'
import { useNewChatAction } from '../model/useNewChatAction'
import { useProjectRoute } from '../model/useProjectRoute'
import { useRailActions } from '../model/useRailActions'
import { useStandaloneApp } from '../model/useStandaloneApp'
import { useMenuTerminalBuses, useWorkspaceBuses } from '../model/useWorkspaceBuses'
import { ProjectSurface } from '@/shared/contrib/projectSurfaces'
import { MiniAppBackgroundMounts, useContributedRailSections } from './MiniAppRail'
import { TitlebarContent } from './TitlebarContent'
import { WorkspaceConnectionStatus } from './WorkspaceConnectionStatus'

// The Files rail is closed on the common startup path: its tree, search, drag and drop and
// source-control decoration are paid for only when the person opens Explorer.
const FileTreeSidebar = lazyNamed(
  () => import('@/features/inspector/ui/FileTreeSidebar'),
  'FileTreeSidebar',
)

// Search and switcher dialogs load on first open, then stay mounted so closing animations and
// reopen latency match an eager surface after that.
const CommandPalette = lazyNamed(
  () => import('@/features/inspector/ui/CommandPalette'),
  'CommandPalette',
)
const GlobalSearchPalette = lazyNamed(
  () => import('@/features/search/ui/GlobalSearchPalette'),
  'GlobalSearchPalette',
)
const QuickOpen = lazyNamed(() => import('@/features/inspector/ui/QuickOpen'), 'QuickOpen')
const GoToSymbol = lazyNamed(() => import('@/features/inspector/ui/GoToSymbol'), 'GoToSymbol')
const WorkspaceSymbols = lazyNamed(
  () => import('@/features/inspector/ui/WorkspaceSymbols'),
  'WorkspaceSymbols',
)

// BEFORE PAINT, deliberately: `discoverUi()` registers rail sections and work-item kinds, and
// `hydrateGrid()` filters the restored layout against that kind registry. A kind registered after
// hydration is a tab silently dropped from the person's saved layout; module scope is what
// guarantees the order holds before React renders anything.
discoverUi()
hydrateGrid()

const NO_RUNTIME_STATUS = () => undefined

/** Set when this page is a mini app installed as its own app; fixed for the page's life. */
const STANDALONE_APP = standaloneApp()

function useRuntimeStatus(): RuntimeStatus | undefined {
  return useSyncExternalStore(subscribeRuntimeStatus, runtimeStatus, NO_RUNTIME_STATUS)
}

/**
 * The workbench: one project's files, editors, terminals, browser and mini apps around its chats.
 * Chats are localixd's, drawn by the shared chat in grid tabs; the page owns only the project.
 */
export function WorkspacePage() {
  useEffect(() => installBrowserPageWindowTransfers(), [])
  useEffect(() => installBrowserPageOwnership(), [])
  useEffect(() => installWorkspaceDragPreviews(), [])
  const workspaceTransferReady = useWorkspaceTabTransfer()
  useDeadTerminalCleanup()
  const runtimeState = useRuntimeStatus()
  const isMobile = useIsMobile()
  const nav = useRoutedNavigation()
  // A standalone app picks its own project (`useStandaloneApp`), never the landing one.
  const { loaded, projectId } = useProjectRoute(nav.projectId, nav.goReplace, !STANDALONE_APP)
  const projectName = useProjectStore(
    (s) => s.projects.find((project) => project.id === projectId)?.name ?? null,
  )
  const projectsError = useProjectStore((s) => s.projectsError)
  const uiNavigation = useUiNavigation({ projectId })

  const { enabledMiniAppNames, miniApps, miniAppsPending, thirdPartyViewsV, contribScope } =
    useMiniAppContributions({ routeProjectId: projectId, onHomeRoute: false })
  const miniAppCategories = useMemo(
    () => new Map(miniApps.map((app) => [app.name, app.category])),
    [miniApps],
  )
  // Restore the last open/closed state on desktop; on mobile the sidebar is a full overlay, so
  // reopening it on load would hide the workbench. A first run starts collapsed.
  const [sidebarOpen, setSidebarOpen] = useState(() => initialSidebarOpen(isMobileViewport()))
  useEffect(() => {
    if (isMobile) return
    rememberSidebarOpen(sidebarOpen)
  }, [sidebarOpen, isMobile])

  const { resolvedTheme } = useTheme()
  useStandaloneApp(STANDALONE_APP, {
    enabledMiniAppNames,
    projectId,
    switchProject: nav.switchProject,
    resolvedTheme,
  })
  // Host-level "keep this machine awake" control (rail toggle below).
  const keepAwake = useSystemToggle('keep-awake', loaded)
  const [confirmKeepAwake, setConfirmKeepAwake] = useState(false)

  const {
    commandPalette,
    setCommandPalette,
    quickOpen,
    setQuickOpen,
    projectSwitcher,
    setProjectSwitcher,
    goToSymbol,
    setGoToSymbol,
    workspaceSymbols,
    setWorkspaceSymbols,
    globalSearch,
    setGlobalSearch,
    commandPaletteMounted,
    quickOpenMounted,
    projectSwitcherMounted,
    goToSymbolMounted,
    workspaceSymbolsMounted,
    globalSearchMounted,
    closeFocusedTab,
    cycleFocusedTab,
    focusAdjacentGroup,
    openTerminalTab,
    reopenClosedTab,
    startNewChatRef,
    toggleMaximizeFocused,
    toggleSidebar,
  } = useEditorGridCommands({ isMobile, setSidebarOpen, projectId })
  // Native File/Project menu → "Open Folder…" reuses the shared add-folder flow.
  const addProjectFolder = useAddProjectFolder()

  const switchSection = useCallback(
    // Any core section id, or one contributed through the open rail-section registry.
    (id: string | null) => nav.openSection(id != null && isSectionId(id) ? id : null),
    [nav],
  )

  useWorkspaceBuses({ projectId, projectName, switchSection, setSidebarOpen })

  // Problems opens from the status bar's diagnostics indicator, as one grid item per project.
  const openProblems = useCallback(() => {
    const project = requireProject(projectId)
    if (!project) return
    useGridStore
      .getState()
      .openItem({ kind: 'problems', id: 'problems', title: 'Problems', scope: project })
  }, [projectId])

  const { paletteCommands, startNewChat } = useNewChatAction({
    projectId,
    cycleFocusedTab,
    enabledMiniAppNames,
    focusAdjacentGroup,
    isMobile,
    openProblems,
    openTerminalTab,
    reopenClosedTab,
    setGlobalSearch,
    setGoToSymbol,
    setProjectSwitcher,
    setQuickOpen,
    setSidebarOpen,
    setWorkspaceSymbols,
    startNewChatRef,
    switchSection,
    thirdPartyViewsVersion: thirdPartyViewsV,
    toggleSidebar,
    toggleMaximizeFocused,
  })

  useMenuTerminalBuses({
    projectId,
    addProjectFolder,
    closeFocusedTab,
    openTerminalTab,
    setCommandPalette,
    setSidebarOpen,
    switchSection,
    toggleSidebar,
  })

  const miniAppViews = useMiniAppContributionsSync({
    hasHydrated: loaded,
    routeProjectId: contribScope,
    thirdPartyViewsV,
  })
  const capabilityScope = projectId ?? ''
  const railActions = useRailActions({
    miniAppViews,
    capabilityScope,
    projectId,
    keepAwake,
    isMobile,
    setSidebarOpen,
    setConfirmKeepAwake,
  })
  const contributedRailSections = useContributedRailSections(capabilityScope)

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      tauriFrontendLog('startup', `shell.paint epochMs=${Date.now()} ui=${__UI_BUILD__}`)
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  useEffect(() => {
    if (loaded) tauriFrontendLog('startup', `workspace.ready epochMs=${Date.now()}`)
  }, [loaded])

  return (
    <WorkspaceShell
      chrome={STANDALONE_APP ? 'app' : 'workspace'}
      isMobile={isMobile}
      sidebarOpen={sidebarOpen}
      activeSectionId={nav.sectionId}
      onSectionChange={switchSection}
      railActions={railActions}
      miniAppsPending={miniAppsPending}
      miniAppCategories={miniAppCategories}
      miniAppsManageUri="localix://ui/work-item/mini-app-store"
      onNavigateUi={(uri) => {
        navigateUi(uri, uiNavigation)
      }}
      createChatBusy={!projectId}
      railSections={
        loaded
          ? [
              {
                id: 'files',
                icon: <FolderTree className="size-4.5" />,
                label: 'Files',
                content: (
                  <Suspense fallback={<LoadingHint className="min-h-0 flex-1 text-xs" />}>
                    <FileTreeSidebar />
                  </Suspense>
                ),
                customizable: true,
                defaultArea: 'top',
              },
              // Subsystem rail sections come from the open rail-section registry, populated by
              // contrib discovery (`discoverUi`); workbench sections start in the "…" overflow.
              ...contributedRailSections,
            ]
          : []
      }
      onOpenSidebar={() => setSidebarOpen(true)}
      onCloseSidebar={() => setSidebarOpen(false)}
      onCreateChat={startNewChat}
      titlebarContent={
        <TitlebarContent
          app={STANDALONE_APP ? { name: STANDALONE_APP.name, onNewChat: startNewChat } : undefined}
        />
      }
      headerStatus={
        <WorkspaceConnectionStatus
          hasHydrated={loaded}
          error={projectsError}
          runtimeState={runtimeState}
          onRetry={() => {
            if (runtimeState === 'error') {
              restartDesktopApp()
              return
            }
            void useProjectStore.getState().loadProjects()
          }}
        />
      }
      statusProjectId={projectId}
      footer={<StatusBar onOpenProblems={openProblems} />}
    >
      <Suspense fallback={<LoadingHint>Opening workspace…</LoadingHint>}>
        {workspaceTransferReady && <GridView resolvedTheme={resolvedTheme} isMobile={isMobile} />}
      </Suspense>
      {loaded && (
        <>
          <MiniAppBackgroundMounts />
          {projectId && <ProjectSurface surface="workspace.background" projectId={projectId} />}
          {commandPaletteMounted && (
            <Suspense fallback={null}>
              <CommandPalette
                projectId={projectId}
                open={commandPalette}
                onOpenChange={setCommandPalette}
                commands={paletteCommands}
              />
            </Suspense>
          )}
          {globalSearchMounted && (
            <Suspense fallback={null}>
              <GlobalSearchPalette
                projectId={projectId}
                open={globalSearch}
                onOpenChange={setGlobalSearch}
                commands={paletteCommands}
              />
            </Suspense>
          )}
          {quickOpenMounted && (
            <Suspense fallback={null}>
              <QuickOpen projectId={projectId} open={quickOpen} onOpenChange={setQuickOpen} />
            </Suspense>
          )}
          {goToSymbolMounted && (
            <Suspense fallback={null}>
              <GoToSymbol projectId={projectId} open={goToSymbol} onOpenChange={setGoToSymbol} />
            </Suspense>
          )}
          {workspaceSymbolsMounted && (
            <Suspense fallback={null}>
              <WorkspaceSymbols
                projectId={projectId}
                open={workspaceSymbols}
                onOpenChange={setWorkspaceSymbols}
              />
            </Suspense>
          )}
          {projectSwitcherMounted && (
            <Suspense fallback={null}>
              <ProjectSwitcher open={projectSwitcher} onOpenChange={setProjectSwitcher} />
            </Suspense>
          )}
          <ConfirmDialog
            open={confirmKeepAwake}
            variant="default"
            title={
              keepAwake.state?.enabled
                ? 'Let this computer sleep again?'
                : 'Keep this computer awake?'
            }
            description={
              keepAwake.state?.enabled
                ? 'Localix will stop holding the system awake. A long agent run could be interrupted if the machine sleeps.'
                : 'Prevents this computer from sleeping while Localix runs, so long agent runs aren’t interrupted. Turn it off any time from the same button.'
            }
            confirmLabel={keepAwake.state?.enabled ? 'Allow sleep' : 'Keep awake'}
            onConfirm={() => {
              void keepAwake.toggle()
              setConfirmKeepAwake(false)
            }}
            onClose={() => setConfirmKeepAwake(false)}
          />
        </>
      )}
    </WorkspaceShell>
  )
}
