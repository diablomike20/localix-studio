import { afterAll, beforeAll, expect, test } from 'bun:test'
import { useEffect } from 'react'
import { z } from 'zod'
import { registerDom } from '@localixai/kit/testing/dom'

import { useTableGame } from './game-table'
import { bindMiniAppUiRuntime, type MiniAppUiRuntime } from './runtime'
import { bindMiniAppUiTransport } from './transport'
import { WorkItemProjectProvider } from './work-item-project'

let teardown: () => Promise<void>
beforeAll(() => {
  teardown = registerDom()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterAll(async () => teardown())

const schema = z.object({ moves: z.number(), owes: z.boolean() })
type Game = z.infer<typeof schema>

/** A board on `projectId`, over a backend that records every request and plays a move. */
async function mount(projectId: string | null) {
  const { act } = await import('react')
  const { createRoot } = await import('react-dom/client')
  let game: Game = { moves: 0, owes: false }
  const requests: { path: string; body?: unknown }[] = []
  const unbindTransport = bindMiniAppUiTransport({
    url: (path) => path,
    request: async (path, init) => {
      const body = init?.body ? JSON.parse(init.body as string) : undefined
      requests.push({ path, ...(body ? { body } : {}) })
      if (path.includes('/game/move')) game = { moves: game.moves + 1, owes: true }
      return Response.json(game)
    },
  })
  const unbindRuntime = bindMiniAppUiRuntime({} as unknown as MiniAppUiRuntime)
  let latest!: ReturnType<typeof useTableGame<Game>>
  function Probe() {
    const game = useTableGame({
      miniApp: 'toy',
      route: '/rpc/toy',
      schema,
      active: true,
      quick: (snapshot) => snapshot?.owes ?? false,
      failureMessage: 'The board could not be read.',
    })
    useEffect(() => {
      latest = game
    })
    return null
  }
  const root = createRoot(document.createElement('div'))
  await act(async () =>
    root.render(
      <WorkItemProjectProvider projectId={projectId}>
        <Probe />
      </WorkItemProjectProvider>,
    ),
  )
  return {
    act,
    requests,
    game: () => latest,
    unmount: async () => {
      await act(async () => root.unmount())
      unbindTransport()
      unbindRuntime()
    },
  }
}

test('the board reads and acts on its own project, and shows the action’s answer', async () => {
  const board = await mount('s 1')
  try {
    expect(board.game().hasTable).toBe(true)
    expect(board.game().snapshot).toEqual({ moves: 0, owes: false })
    await board.act(async () => board.game().act('move', { cell: 4 }))
    expect(board.game().snapshot).toEqual({ moves: 1, owes: true })
    expect(board.requests.slice(0, 2)).toEqual([
      { path: '/rpc/toy/game?projectId=s%201' },
      { path: '/rpc/toy/game/move?projectId=s%201', body: { cell: 4 } },
    ])
    // The answer says the other side owes a turn: the board looks again, still at its own project.
    expect(board.requests.every(({ path }) => path.endsWith('?projectId=s%201'))).toBe(true)
  } finally {
    await board.unmount()
  }
})

test('a board that belongs to no project has no table, and asks the server nothing', async () => {
  const board = await mount(null)
  try {
    expect(board.game().hasTable).toBe(false)
    expect(board.game().snapshot).toBeNull()
    expect(board.requests).toEqual([])
  } finally {
    await board.unmount()
  }
})
