import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { registerDom } from '@localixai/kit/testing/dom'
import { consumeSettingsNav } from '@/shared/lib/settingsNavBus'
import { turns as settle } from '@/testing/settle'

let teardown: () => Promise<void>
beforeAll(() => {
  teardown = registerDom()
  ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await teardown()
})
beforeEach(() => consumeSettingsNav())
afterEach(() => consumeSettingsNav())

describe('warm-hidden core viewers', () => {
  test('media bytes and mini app HTML wait for selection and stay cached while warm', async () => {
    const React = await import('react')
    const { createRoot } = await import('react-dom/client')
    const { act } = React
    const { BridgedMiniAppView } = await import('@/features/inspector/ui/BridgedMiniAppView')
    const { MediaFileTab } = await import('@/features/inspector/ui/MediaFileTab')
    const { WorkItemVisibilityProvider } = await import('@localixai/mini-app-sdk/ui/visibility')

    const mediaFetch = spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('hello', { headers: { 'content-type': 'text/plain' } }),
    )
    let miniAppFetches = 0
    const fetchHtml = () => {
      miniAppFetches++
      return Promise.resolve('<p>Plugin</p>')
    }
    function Surface({ visible }: { visible: boolean }) {
      return (
        <WorkItemVisibilityProvider visible={visible}>
          <MediaFileTab mediaId="media-1" name="note.txt" />
          <BridgedMiniAppView miniAppName="example" viewName="panel" fetchHtml={fetchHtml} />
        </WorkItemVisibilityProvider>
      )
    }

    const root = createRoot(document.createElement('div'))
    await act(async () => {
      root.render(<Surface visible={false} />)
      await settle()
    })
    expect(mediaFetch).toHaveBeenCalledTimes(0)
    expect(miniAppFetches).toBe(0)

    await act(async () => {
      root.render(<Surface visible />)
      await settle()
    })
    expect(mediaFetch).toHaveBeenCalledTimes(1)
    expect(miniAppFetches).toBe(1)

    await act(async () => root.render(<Surface visible={false} />))
    await act(async () => {
      root.render(<Surface visible />)
      await settle()
    })
    expect(mediaFetch).toHaveBeenCalledTimes(1)
    expect(miniAppFetches).toBe(1)

    await act(async () => root.unmount())
    mediaFetch.mockRestore()
  })

  test('the Settings project list stays dormant in a hidden tab', async () => {
    const React = await import('react')
    const { createRoot } = await import('react-dom/client')
    const { MemoryRouter } = await import('react-router')
    const { SWRConfig } = await import('swr')
    const { act } = React
    const { backendClient } = await import('@/shared/api/client')
    const { shellCommandApi } = await import('@/shared/api/shell-command-client')
    const { SettingsPanel } = await import('@/features/settings/ui/SettingsPanel')
    const { WorkItemVisibilityProvider } = await import('@localixai/mini-app-sdk/ui/visibility')

    const projects = spyOn(backendClient, 'listProjects').mockResolvedValue([])
    const shellStatus = spyOn(shellCommandApi, 'status').mockResolvedValue({
      available: false,
    } as never)
    function Surface({ visible }: { visible: boolean }) {
      return (
        <MemoryRouter>
          <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
            <WorkItemVisibilityProvider visible={visible}>
              <SettingsPanel activeTab="system" />
            </WorkItemVisibilityProvider>
          </SWRConfig>
        </MemoryRouter>
      )
    }

    const root = createRoot(document.createElement('div'))
    await act(async () => {
      root.render(<Surface visible={false} />)
      await settle()
    })
    expect(projects).toHaveBeenCalledTimes(0)
    expect(shellStatus).toHaveBeenCalledTimes(0)

    await act(async () => {
      root.render(<Surface visible />)
      await settle()
    })
    expect(projects).toHaveBeenCalledTimes(1)
    expect(shellStatus).toHaveBeenCalledTimes(1)

    await act(async () => root.unmount())
    projects.mockRestore()
    shellStatus.mockRestore()
  })
})
