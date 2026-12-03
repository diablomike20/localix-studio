import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test'
import type { ProjectSurfaceProps } from '@localixai/mini-app-sdk/ui'
import { registerDom } from '@localixai/kit/testing/dom'

import { flushRegistryChanges, noteRegistryChange } from './registryChanges'
import { setEnabledMiniAppNames } from './miniAppActivation'
import { ProjectSurface, registerProjectSurface, removeProjectSurfacesOf } from './projectSurfaces'

let teardown: () => Promise<void>

beforeAll(() => {
  teardown = registerDom()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

beforeEach(() => setEnabledMiniAppNames(new Set(['alpha', 'beta'])))

afterEach(() => {
  setEnabledMiniAppNames(null)
  removeProjectSurfacesOf('alpha')
  removeProjectSurfacesOf('beta')
})

afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await teardown()
})

function Marker(name: string) {
  return function Mark({ projectId }: ProjectSurfaceProps) {
    return <span data-surface={name}>{projectId}</span>
  }
}

async function mount(surface: 'workspace.background' | 'breadcrumb.trailing', projectId: string) {
  const { act } = await import('react')
  const { createRoot } = await import('react-dom/client')
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<ProjectSurface surface={surface} projectId={projectId} />))
  return {
    host,
    act,
    unmount: async () => {
      await act(async () => root.unmount())
      host.remove()
    },
  }
}

test('every mini app filling a surface renders, for the project on screen', async () => {
  registerProjectSurface({
    surface: 'breadcrumb.trailing',
    miniAppName: 'alpha',
    Component: Marker('a'),
  })
  registerProjectSurface({
    surface: 'breadcrumb.trailing',
    miniAppName: 'beta',
    Component: Marker('b'),
  })
  registerProjectSurface({
    surface: 'workspace.background',
    miniAppName: 'beta',
    Component: Marker('bg'),
  })
  const view = await mount('breadcrumb.trailing', 'p1')
  const shown = [...view.host.querySelectorAll('[data-surface]')].map(
    (node) => `${node.getAttribute('data-surface')}:${node.textContent}`,
  )
  expect(shown).toEqual(['a:p1', 'b:p1'])
  await view.unmount()
})

test('a surface registered after mount appears, and an unloaded mini app leaves it', async () => {
  const view = await mount('workspace.background', 'p2')
  expect(view.host.querySelector('[data-surface]')).toBeNull()
  await view.act(async () => {
    registerProjectSurface({
      surface: 'workspace.background',
      miniAppName: 'alpha',
      Component: Marker('late'),
    })
    noteRegistryChange()
    flushRegistryChanges()
  })
  expect(view.host.querySelector('[data-surface="late"]')?.textContent).toBe('p2')
  await view.act(async () => {
    removeProjectSurfacesOf('alpha')
    noteRegistryChange()
    flushRegistryChanges()
  })
  expect(view.host.querySelector('[data-surface]')).toBeNull()
  await view.unmount()
})

test('one mini app fills a surface once, however often it registers', async () => {
  registerProjectSurface({
    surface: 'breadcrumb.trailing',
    miniAppName: 'alpha',
    Component: Marker('a'),
  })
  registerProjectSurface({
    surface: 'breadcrumb.trailing',
    miniAppName: 'alpha',
    Component: Marker('a'),
  })
  const view = await mount('breadcrumb.trailing', 'p3')
  expect(view.host.querySelectorAll('[data-surface]').length).toBe(1)
  await view.unmount()
})

test('a disabled mini app mounts nothing, so its poller stops with it', async () => {
  registerProjectSurface({
    surface: 'workspace.background',
    miniAppName: 'alpha',
    Component: Marker('a'),
  })
  registerProjectSurface({
    surface: 'workspace.background',
    miniAppName: 'beta',
    Component: Marker('b'),
  })
  const view = await mount('workspace.background', 'p4')
  await view.act(async () => setEnabledMiniAppNames(new Set(['beta'])))
  const shown = [...view.host.querySelectorAll('[data-surface]')].map((node) =>
    node.getAttribute('data-surface'),
  )
  expect(shown).toEqual(['b'])
  await view.unmount()
})
