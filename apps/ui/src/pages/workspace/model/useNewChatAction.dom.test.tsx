import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  mock,
  spyOn,
  test,
} from 'bun:test'
import type { ComponentProps } from 'react'
import { registerDom } from '@localixai/kit/testing/dom'
import { useGridStore } from '@/entities/workspace-grid/model'
import { toast } from '@/shared/lib/notify'

await mock.module('./useWorkspacePalette', () => ({
  useWorkspacePalette: () => [],
}))

let teardown: () => Promise<void>
beforeAll(() => {
  teardown = registerDom()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterAll(async () => teardown())
beforeEach(() => useGridStore.getState().resetLayout())
afterEach(() => useGridStore.getState().resetLayout())

const noop = () => {}
const chats = () =>
  Object.values(useGridStore.getState().items).filter((item) => item.kind === 'chat')

/** Renders a button wired to the hook, as the workbench's "New chat" is. */
async function renderButton(projectId: string | null) {
  const React = await import('react')
  const { act, useRef } = React
  const { createRoot } = await import('react-dom/client')
  const { useNewChatAction } = await import('./useNewChatAction')
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)

  function Harness() {
    const startNewChatRef = useRef<() => void>(noop)
    const options: Parameters<typeof useNewChatAction>[0] = {
      projectId,
      isMobile: false,
      setSidebarOpen: noop,
      startNewChatRef,
      enabledMiniAppNames: null,
      thirdPartyViewsVersion: 0,
      switchSection: noop,
      openProblems: noop,
      setGlobalSearch: noop,
      setQuickOpen: noop,
      setGoToSymbol: noop,
      setWorkspaceSymbols: noop,
      setProjectSwitcher: noop,
      openTerminalTab: noop,
      toggleSidebar: noop,
      toggleMaximizeFocused: noop,
      focusAdjacentGroup: noop,
      cycleFocusedTab: noop,
      reopenClosedTab: noop,
    }
    // React invokes this handler with a MouseEvent, which `startNewChat` must ignore.
    const onClick: ComponentProps<'button'>['onClick'] = useNewChatAction(options).startNewChat
    return (
      <button type="button" onClick={onClick}>
        New chat
      </button>
    )
  }

  await act(async () => root.render(<Harness />))
  return {
    press: () => act(async () => host.querySelector('button')!.click()),
    done: async () => {
      await act(async () => root.unmount())
      host.remove()
    },
  }
}

describe('useNewChatAction DOM boundary', () => {
  test("New chat opens another chat tab in the page's project each time it is pressed", async () => {
    // A chat's id carries the time it was opened; the clock moves on between the two presses.
    let now = 1_000
    const clock = spyOn(Date, 'now').mockImplementation(() => (now += 1_000))
    const view = await renderButton('project-route')
    try {
      await view.press()
      expect(chats()).toHaveLength(1)
      expect(chats()[0]).toMatchObject({
        scope: 'project-route',
        payload: { projectId: 'project-route' },
      })
      // A fresh chat each press: the tab opened before is left as it was.
      await view.press()
      expect(chats()).toHaveLength(2)
    } finally {
      clock.mockRestore()
      await view.done()
    }
  })

  test('File ▸ New Chat in the app menu (Cmd+N) opens a chat tab in the project, as the button does', async () => {
    const { runMenuCommand } = await import('@/shared/lib/menuBus')
    const view = await renderButton('project-route')
    try {
      const { act } = await import('react')
      await act(async () => runMenuCommand('new_chat'))
      expect(chats()).toHaveLength(1)
      expect(chats()[0]).toMatchObject({ scope: 'project-route' })
    } finally {
      await view.done()
    }
  })

  test('with no project open, New chat opens nothing and says why', async () => {
    const info = spyOn(toast, 'info').mockImplementation(() => 'id')
    const view = await renderButton(null)
    try {
      await view.press()
      expect(chats()).toHaveLength(0)
      expect(info).toHaveBeenCalledWith('Open a project first')
    } finally {
      info.mockRestore()
      await view.done()
    }
  })
})
