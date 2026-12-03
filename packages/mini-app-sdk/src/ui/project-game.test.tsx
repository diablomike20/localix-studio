import { afterAll, beforeAll, expect, test } from 'bun:test'
import { registerDom } from '@localixai/kit/testing/dom'

import { projectGameUi } from './project-game'
import { recordingMiniAppUiHost } from './testing'

let teardown: () => Promise<void>
beforeAll(() => {
  teardown = registerDom()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterAll(async () => teardown())

const BOARD = 'localix://resource/toy/game'
const Icon = () => null
const seen: { active: boolean }[] = []
function Workspace(props: { active: boolean }) {
  seen.push(props)
  return <p>the board</p>
}
const registerUi = projectGameUi({
  miniApp: 'toy',
  kind: 'toy:game',
  title: 'Toy',
  label: 'Toy — play against the agent',
  keywords: ['game', 'toy'],
  Icon,
  Workspace,
  loading: <p>Opening Toy…</p>,
  agentContext: { description: 'This project’s toy board.', tools: ['toy'] },
  isBoardUri: (uri) => uri === BOARD,
})

test('registers one board per project, its launcher and the anchor its tool opens — once per host', () => {
  const { host, registrations } = recordingMiniAppUiHost()
  registerUi(host)
  registerUi(host)

  expect(registrations.workItems).toEqual([
    {
      kind: 'toy:game',
      Component: expect.any(Function),
      Icon,
      restorable: true,
      scope: 'project',
      agentContext: { description: 'This project’s toy board.', tools: ['toy'] },
    },
  ])
  expect(registrations.railViewlets).toEqual([
    {
      kind: 'toy:game',
      title: 'Toy',
      label: 'Toy — play against the agent',
      defaultArea: 'overflow',
      keywords: ['game', 'toy'],
      Icon,
    },
  ])
  expect(registrations.anchors).toEqual([
    {
      id: 'toy:game-anchor',
      namespaces: ['toy'],
      icons: { game: Icon },
      resolve: expect.any(Function),
    },
  ])
  // Another host is another registration.
  const other = recordingMiniAppUiHost()
  registerUi(other.host)
  expect(other.registrations.workItems).toHaveLength(1)
})

test('the board URI opens the board; any other URI is left to other anchors', () => {
  const { host, registrations } = recordingMiniAppUiHost()
  registerUi(host)
  const anchor = registrations.anchors[0] as { resolve: (uri: string) => unknown }

  expect(anchor.resolve(BOARD)).toEqual({
    kind: 'work-item',
    workKind: 'toy:game',
    id: 'toy:game',
    title: 'Toy',
  })
  expect(anchor.resolve('localix://resource/toy/other')).toBeNull()
})

test('the work item shows the board, active while the tab is visible', async () => {
  const { act } = await import('react')
  const { createRoot } = await import('react-dom/client')
  const { host, registrations } = recordingMiniAppUiHost()
  registerUi(host)
  const { Component } = registrations.workItems[0] as {
    Component: (props: { visible: boolean }) => null
  }
  const element = document.createElement('div')
  const root = createRoot(element)
  try {
    await act(async () => root.render(<Component visible={false} />))
    expect(element.textContent).toBe('the board')
    expect(seen.at(-1)).toEqual({ active: false })
  } finally {
    await act(async () => root.unmount())
  }
})
