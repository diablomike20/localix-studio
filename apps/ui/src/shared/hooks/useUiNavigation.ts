import { useMemo } from 'react'
import { useRoutedNavigation } from './useRoutedNavigation'
import { inspector, type OpenWorkItemRequest } from '@/shared/lib/inspectorBus'
import { navigateSettings } from '@/shared/lib/settingsNavBus'
import type { UiNavigationHost, UiNavigationTarget } from '@/shared/lib/uiNavigation'
import { openSidebarSection } from '@/shared/lib/sidebarSectionBus'
import { runUiCommand } from '@/shared/contrib/uiCommands'
import { openUiOverlay } from '@/shared/lib/uiOverlayBus'

export interface UiNavigationOptions {
  /**
   * The project this navigation acts for: the one the tab or page it was created in belongs to.
   * Required, and `null` only for an app-level surface such as Settings. A file or work-item
   * anchor that names no project opens here; one that names its own project opens there.
   */
  projectId: string | null
}

/**
 * The tab a `work-item` target opens, in the project the navigation was created for. With none,
 * the scope is `null`: the grid opens an app-level kind there and refuses a project kind
 * (`resolveOpenScope`), so nothing guesses a project for it.
 */
export function workItemRequestOf(
  target: Extract<UiNavigationTarget, { kind: 'work-item' }>,
  projectId: string | null,
): OpenWorkItemRequest {
  const { kind: _kind, ...item } = target
  return { ...item, scope: projectId }
}

function openInspectorTarget(
  target: Extract<UiNavigationTarget, { kind: 'inspector' }>,
  projectId: string | null,
): void {
  if (target.target === 'global-search') {
    // A project's Search tab: none opens for a navigation that belongs to no project.
    if (projectId) inspector.openGlobalSearch(projectId, target.query, target.searchScope)
  } else if (target.target === 'terminal') {
    // `command`/`title` are forwarded, not dropped. The anchor contract declares a terminal
    // PROFILE — "open a pane running X" — and the bus has always accepted one; this adapter read
    // only `mode`, so every profile ever resolved through here opened a plain shell instead, and
    // did it silently.
    const terminalProject = target.projectId ?? projectId
    if (!terminalProject) return
    inspector.openTerminal(terminalProject, {
      mode: target.terminalMode,
      command: target.command,
      title: target.title,
    })
  }
}

/** Concrete host adapter shared by every URI-navigation consumer. */
export function useUiNavigation(options: UiNavigationOptions): UiNavigationHost {
  const nav = useRoutedNavigation()
  const switchProject = nav.switchProject
  const { projectId } = options

  return useMemo<UiNavigationHost>(
    () => ({
      open: (target, access) => {
        switch (target.kind) {
          case 'project':
            switchProject(target.projectId)
            break
          case 'settings':
            inspector.openSettings()
            navigateSettings(target.tab, target.anchor, target.scope, target.entryId)
            break
          case 'command':
            runUiCommand(target.commandId, access?.allowWrite === true, target.params)
            break
          case 'overlay':
            openUiOverlay(target.overlayId, target.params)
            break
          case 'file': {
            // A file anchor opens in the project it names, else the one this navigation acts for,
            // or not at all. Its columns are 1-indexed (what an agent reads off a location); the
            // editor's open options are 0-based characters.
            const fileProject = target.project ?? projectId
            if (!fileProject) break
            inspector.openFile({
              projectId: fileProject,
              path: target.path,
              line: target.line,
              ...(target.column ? { column: target.column - 1 } : {}),
              ...(target.endLine ? { endLine: target.endLine } : {}),
              ...(target.endColumn ? { endColumn: target.endColumn - 1 } : {}),
            })
            break
          }
          case 'rail-section':
            openSidebarSection(target.sectionId)
            break
          case 'inspector':
            openInspectorTarget(target, projectId)
            break
          case 'work-item':
            inspector.openWorkItem(workItemRequestOf(target, projectId))
            break
          case 'work-item-focus':
            inspector.focusWorkItem(target.id)
            break
        }
      },
    }),
    [projectId, switchProject],
  )
}
