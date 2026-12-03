// Selecting a restored project must not re-activate its chat over the tab that was
// active when the shell was serialized. The assertion spans grid hydration and the
// project sync this widget owns, so it lives here: `features/workspace-grid`,
// where the rest of the hydration tests live, may not import a widget.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import type { PersistedGrid } from '@/entities/workspace-grid/model/persistence'
import { __resetGridForTests } from '@/entities/workspace-grid/model/store'
import {
  activeWorkItemContribution,
  findLeaf,
  groupViewModel,
  hydrateGrid,
  reconcileUnavailableContributedItems,
  useGridStore,
} from '@/entities/workspace-grid/model'
import { workItemKindRegistry } from '@/shared/contrib/uiContrib'
import { miniAppUiHostFor } from '@/shared/contrib/host'
import { setEnabledMiniAppNames } from '@/shared/contrib/miniAppActivation'
import { syncGridProject } from './useGridProjectSync'

const STORAGE_KEY = 'workspace_grid_v2'

// A sibling *.dom test in this directory registers a DOM, which leaves a READ-ONLY
// `localStorage` accessor on globalThis for whatever runs next in the same process.
// Plain assignment throws against it, so define the property instead — that overrides
// an accessor and a plain value alike, and stays deletable for the teardown below.
function installStorage(): Map<string, string> {
  const map = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    },
  })
  return map
}

describe('a restored project keeps the tab it was serialized with', () => {
  beforeEach(() => {
    __resetGridForTests()
    setEnabledMiniAppNames(null)
    installStorage()
  })
  afterEach(() => {
    __resetGridForTests()
    setEnabledMiniAppNames(null)
    delete (globalThis as { localStorage?: unknown }).localStorage
  })

  test('a project contributed-workspace tab survives cold hydration and remains selected after activation', () => {
    const projectId = 'project-with-board'
    const boardTab = 'sample-space:workspace'
    const chatTab = `chat:${projectId}`
    const serialized: PersistedGrid = {
      root: {
        type: 'leaf',
        id: 'group-root',
        tabs: [chatTab, boardTab],
        activeTab: boardTab,
      },
      items: [
        {
          kind: 'chat',
          id: chatTab,
          title: 'Board project',
          scope: projectId,
          payload: { projectId },
        },
        {
          kind: 'sample-space:workspace',
          id: boardTab,
          title: 'Sample workspace',
          scope: projectId,
          payload: { boardId: 'board-1' },
        },
      ],
      activeGroup: 'group-root',
      maximizedGroup: null,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serialized))

    // Reload happens before the enabled-mini-app snapshot and its lazy UI chunk.
    hydrateGrid()
    expect(useGridStore.getState().items[boardTab]?.payload).toEqual({ boardId: 'board-1' })

    if (!workItemKindRegistry.getRegistered('sample-space:workspace')) {
      miniAppUiHostFor('sample-space').workItems.register({
        kind: 'sample-space:workspace',
        Component: () => null,
        Icon: () => null,
        restorable: true,
        scope: 'project',
      })
    }
    setEnabledMiniAppNames(new Set(['sample-space']))
    reconcileUnavailableContributedItems()

    // Selecting the restored project must not re-activate its chat over the
    // board that was active when the shell was serialized.
    syncGridProject(useGridStore.getState(), projectId, null)
    const state = useGridStore.getState()
    const leaf = findLeaf(state.root, 'group-root')!
    const view = groupViewModel(
      leaf,
      state.items,
      state.activeScope,
      state.warmScopes,
      state.scopeActiveTab,
    )

    expect(activeWorkItemContribution('sample-space:workspace')).toBeDefined()
    expect(view.visibleTabs).toContain(boardTab)
    expect(view.visibleActive).toBe(boardTab)
    expect(view.mountIds[0]).toBe(boardTab)
  })
})
