import { describe, expect, test } from 'bun:test'
import type { MiniAppWakeRequest } from '@localixai/mini-app-sdk/backend'

import { MINI_APP_WAKE_MESSAGE_MAX, createMiniAppWakes, frameMiniAppWake } from './mini-app-wake'

// Neutral mini app names on purpose: core may not name a bundled mini app, tests included.
const GAME = 'board-game'
const OPS = 'ops-console'

/** A host whose chats are open when `open` says so, recording what each was sent. */
function host(open = true) {
  const delivered: Array<{ projectId: string; content: string }> = []
  const wakes = createMiniAppWakes({
    deliver: (projectId, content) => {
      if (open) delivered.push({ projectId, content })
      return open
    },
  })
  wakes.recordTools([
    { name: GAME, toolNames: ['board_game_move', 'board_game_state'] },
    { name: OPS, toolNames: ['ops_console_pods'] },
  ])
  return { wakes, delivered }
}

const move = (extra: Partial<MiniAppWakeRequest> = {}): MiniAppWakeRequest => ({
  userId: 'u1',
  projectId: 'p1',
  message: 'The user played X in the centre. Your move.',
  tools: ['board_game_move'],
  ...extra,
})

describe('a mini app wake reaches a project chat only as the contract allows', () => {
  test("a wake names only tools the mini app registered — another mini app's is refused by name", async () => {
    const { wakes, delivered } = host()

    const outcome = await wakes.forMiniApp(GAME)(
      move({ tools: ['board_game_move', 'ops_console_pods'] }),
    )

    expect(outcome.status).toBe('refused')
    expect(outcome.status === 'refused' && outcome.reason).toContain(
      'ops_console_pods is not a tool',
    )
    // The reason lists what the mini app DOES own, so the author can fix the name.
    expect(outcome.status === 'refused' && outcome.reason).toContain('board_game_state')
    expect(delivered).toEqual([])
  })

  test.each([
    ['an empty message', { message: '   ' }],
    ['a message past the cap', { message: 'x'.repeat(MINI_APP_WAKE_MESSAGE_MAX + 1) }],
    ['a key outside its alphabet', { key: 'game 1/move 2' }],
    ['no project', { projectId: '' }],
  ] as const)('%s is refused and nothing is delivered', async (_label, extra) => {
    const { wakes, delivered } = host()

    const outcome = await wakes.forMiniApp(GAME)(move(extra))

    expect(outcome.status).toBe('refused')
    expect(delivered).toEqual([])
  })

  test('a delivered wake is framed and sent into its chat', async () => {
    const { wakes, delivered } = host()

    const outcome = await wakes.forMiniApp(GAME)(move({ key: 'g1:2' }))

    expect(outcome).toEqual({ status: 'delivered' })
    expect(delivered).toEqual([
      { projectId: 'p1', content: frameMiniAppWake(GAME, move().message, ['board_game_move']) },
    ])
  })

  test('the frame tells the model who sent it, that the person did not, and what answers it', () => {
    const content = frameMiniAppWake(GAME, 'Your move.', ['board_game_move'])

    expect(content).toStartWith(`[From the "${GAME}" mini app`)
    expect(content).toContain('not typed by the user')
    expect(content).toContain(`Answer with its tools: ${GAME}__board_game_move.`)
    expect(content).toEndWith('\n\nYour move.')
  })

  test('a key is delivered once per mini app: a double click wakes the chat once', async () => {
    const { wakes, delivered } = host()

    await wakes.forMiniApp(GAME)(move({ key: 'k1', tools: [] }))
    await wakes.forMiniApp(GAME)(move({ key: 'k1', tools: [] }))
    await wakes.forMiniApp(OPS)(move({ key: 'k1', tools: [] }))

    expect(delivered).toHaveLength(2)
  })

  test("a rebuilt mini app's renamed tool is refused at once, because a load replaces the record", async () => {
    const { wakes } = host()
    wakes.recordTools([{ name: GAME, toolNames: ['board_game_play'] }])

    const outcome = await wakes.forMiniApp(GAME)(move())

    expect(outcome.status).toBe('refused')
  })

  test('a mini app loaded in two scopes owns the tools of both', async () => {
    const { wakes } = host()
    wakes.recordTools([
      { name: GAME, toolNames: ['board_game_move'] },
      { name: GAME, toolNames: ['board_game_state'] },
    ])

    const outcome = await wakes.forMiniApp(GAME)(
      move({ tools: ['board_game_move', 'board_game_state'] }),
    )

    expect(outcome).toEqual({ status: 'delivered' })
  })

  test('a project with no chat open in Studio is a miss the mini app handles', async () => {
    const { wakes } = host(false)
    expect(await wakes.forMiniApp(GAME)(move())).toEqual({
      status: 'missed',
      reason: 'no chat is open in Studio for this project',
    })
  })
})
