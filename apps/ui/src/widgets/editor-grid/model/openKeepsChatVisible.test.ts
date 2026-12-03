import { beforeEach, describe, expect, test } from 'bun:test'
import { groupViewModel, scopedViewRoot, useGridStore } from '@/entities/workspace-grid/model'
import { __resetGridForTests } from '@/entities/workspace-grid/model/store'
import { makeTerminalItem, placeTerminal } from '@/features/terminal/model/terminalTabPlacement'
import type { InspectorRequest } from '@/shared/lib/inspectorBus'
import { resolveGridLayout } from '../ui/layout'
import { applyGridInspectorRequest } from './useGridInspectorBus'
import { syncGridProject } from './useGridProjectSync'

const get = () => useGridStore.getState()

/** Show `projectId` the way the page does when the route selects it. */
const showChat = (projectId: string) => void syncGridProject(get(), projectId, null)

/** Whether the chat of `projectId` is on screen: its group is laid out, not hidden, and shows it. */
function chatOnScreen(projectId: string): boolean {
  const state = get()
  const layout = resolveGridLayout(scopedViewRoot(state), {
    isMobile: false,
    activeGroup: state.activeGroup,
    maximizedGroup: state.maximizedGroup,
  })
  return layout.leaves.some(
    ({ leaf, hidden }) =>
      !hidden &&
      groupViewModel(leaf, state.items, state.activeScope, [], state.scopeActiveTab)
        .visibleActive === `chat:${projectId}`,
  )
}

const browser = (projectId: string): InspectorRequest => ({
  kind: 'preview',
  projectId,
  previewId: 'p1',
  url: 'https://example.com/',
  version: 0,
})

const file = (projectId: string, path: string): InspectorRequest => ({
  kind: 'file',
  projectId,
  path,
})

const openTerminal = (projectId: string) =>
  placeTerminal(makeTerminalItem({ projectId, terminalId: 't1', owned: false, title: 'Task' }))

beforeEach(() => __resetGridForTests())

describe('opening a work item beside the chat', () => {
  test('a file, the Browser and a terminal open beside the chat, never over it', () => {
    showChat('P1')
    applyGridInspectorRequest(file('P1', '/repo/README.md'))
    expect(chatOnScreen('P1')).toBe(true)
    applyGridInspectorRequest(browser('P1'))
    expect(chatOnScreen('P1')).toBe(true)
    openTerminal('P1')
    expect(chatOnScreen('P1')).toBe(true)
  })

  test('an OS file open is an ordinary open: it maximizes nothing', () => {
    showChat('P1')
    applyGridInspectorRequest(file('P1', '/Downloads/report.pdf'))
    expect(get().maximizedGroup).toBeNull()
    expect(chatOnScreen('P1')).toBe(true)
  })
})

describe('a maximize made in another project', () => {
  // The reported sequence: a group was maximized in one project (an OS file open used to do it),
  // the person went back to another, and the next Browser, terminal or `.md` link hid its chat
  // until they re-selected the project.
  for (const [name, open] of [
    ['the Browser', () => applyGridInspectorRequest(browser('P1'))],
    ['a file link', () => applyGridInspectorRequest(file('P1', '/repo/notes.md'))],
    ['a terminal', () => openTerminal('P1')],
  ] as const) {
    test(`does not hide this project's chat when ${name} opens`, () => {
      // Both chats are already open, as after a restart: going back reveals, never reopens.
      showChat('P1')
      showChat('P2')
      applyGridInspectorRequest(file('P2', '/Downloads/data.json'))
      get().maximizeGroup(get().activeGroup)
      expect(chatOnScreen('P2')).toBe(false)

      showChat('P1')
      expect(chatOnScreen('P1')).toBe(true)
      open()
      expect(get().maximizedGroup).toBeNull()
      expect(chatOnScreen('P1')).toBe(true)
    })
  }

  test('a maximize made in this project still holds while it stays on screen', () => {
    showChat('P1')
    applyGridInspectorRequest(file('P1', '/repo/a.ts'))
    const group = get().activeGroup
    get().maximizeGroup(group)
    applyGridInspectorRequest(file('P1', '/repo/b.ts'))
    expect(get().maximizedGroup).toBe(group)
  })
})
