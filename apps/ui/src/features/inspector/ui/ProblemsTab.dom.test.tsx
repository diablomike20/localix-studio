import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import { registerDom } from '@localixai/kit/testing/dom'
import { WorkItemProjectProvider } from '@localixai/mini-app-sdk/ui/work-item-project'
import type { LspDiagnostic } from '@/shared/api/contracts'
import { applyLspDiagnostics, useLspState, useProjectStore } from '@/entities/project'
import { inspector } from '@/shared/lib/inspectorBus'
import { ProblemsTab } from './ProblemsTab'

let teardown: () => Promise<void>
beforeAll(() => {
  teardown = registerDom()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await teardown()
})

function diagnostic(message: string, line: number): LspDiagnostic {
  return {
    message,
    severity: 1,
    range: { start: { line, character: 2 }, end: { line, character: 6 } },
  } as LspDiagnostic
}

// The Problems tab is one per project. It used to read the project on screen, so a kept-alive tab
// of project A listed B's diagnostics and opened B's files as soon as the person switched to B.
describe('Problems tab ownership', () => {
  test("lists and opens its own project's problems while another project is on screen", async () => {
    const React = await import('react')
    const { act } = React
    const { createRoot } = await import('react-dom/client')
    const originalProject = useProjectStore.getState().activeProjectId
    const originalLsp = useLspState.getState()
    const open = spyOn(inspector, 'openFile').mockImplementation(() => {})
    applyLspDiagnostics('problems-a', '/a/owned.ts', [diagnostic('error owned by A', 4)])
    applyLspDiagnostics('problems-b', '/b/foreign.ts', [diagnostic('error owned by B', 4)])
    useProjectStore.setState({ activeProjectId: 'problems-b' })
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    try {
      await act(async () =>
        root.render(
          <WorkItemProjectProvider projectId="problems-a">
            <ProblemsTab />
          </WorkItemProjectProvider>,
        ),
      )
      expect(host.textContent).toContain('error owned by A')
      expect(host.textContent).not.toContain('error owned by B')

      const row = host.querySelector<HTMLElement>('[title="Error: error owned by A"]')!
      await act(async () => row.click())
      expect(open.mock.calls).toEqual([
        [
          {
            projectId: 'problems-a',
            path: '/a/owned.ts',
            line: 5,
            column: 2,
            endLine: 5,
            endColumn: 6,
          },
        ],
      ])
    } finally {
      await act(async () => root.unmount())
      host.remove()
      open.mockRestore()
      useProjectStore.setState({ activeProjectId: originalProject })
      useLspState.setState(originalLsp)
    }
  })
})
