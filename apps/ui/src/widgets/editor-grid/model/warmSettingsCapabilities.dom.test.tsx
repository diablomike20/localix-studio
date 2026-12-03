import { afterAll, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { registerDom } from '@localixai/kit/testing/dom'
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

describe('warm-hidden Settings data sources', () => {
  // These tests count REQUESTS, so they start from spies nobody restored: `spyOn` over an
  // already-spied method returns the SAME spy, so an earlier file's calls on the one
  // process-wide `backendClient` would be counted below as calls this test provoked.
  beforeEach(() => {
    mock.restore()
  })

  test('the project list a Settings page names scopes with waits until the page is selected', async () => {
    const React = await import('react')
    const { createRoot } = await import('react-dom/client')
    const { act } = React
    const { backendClient } = await import('@/shared/api/client')
    const { useSettingsProjects } = await import('@/features/settings/model/useSettingsProjects')
    const { WorkItemVisibilityProvider } = await import('@localixai/mini-app-sdk/ui/visibility')

    const projects = spyOn(backendClient, 'listProjects').mockResolvedValue([])

    function Page() {
      useSettingsProjects({ report: false })
      return null
    }
    function Surface({ visible }: { visible: boolean }) {
      return (
        <WorkItemVisibilityProvider visible={visible}>
          <Page />
        </WorkItemVisibilityProvider>
      )
    }

    const root = createRoot(document.createElement('div'))
    await act(async () => {
      root.render(<Surface visible={false} />)
      await settle()
    })
    expect(projects).toHaveBeenCalledTimes(0)

    await act(async () => {
      root.render(<Surface visible />)
      await settle()
    })
    expect(projects).toHaveBeenCalledTimes(1)

    await act(async () => root.unmount())
    projects.mockRestore()
  })
})
