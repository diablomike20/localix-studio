import { afterEach, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'

import { agentWaitSchema } from '../agent-wait'
import type { TableRef, Wake } from './agent-turn'
import type { MiniAppWakeRequest } from './host-services'
import { createTurnTable } from './turn-table'

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

/**
 * A toy game: the person and the agent take turns adding to a count, and the game is over at
 * `goal`. `agentTurns` is how many moves the agent owes in a row (a board-game hit keeps the turn).
 */
const gameSchema = z.object({
  id: z.string(),
  count: z.number(),
  goal: z.number(),
  owed: z.number(),
  status: z.enum(['playing', 'over']),
  waiting: agentWaitSchema.nullable(),
})
type Game = z.infer<typeof gameSchema>

class Refused extends Error {}

const add = (game: Game, by: 'you' | 'agent', amount: number): Game => {
  if (game.status !== 'playing') throw new Refused('The game is over.')
  if ((by === 'agent') !== game.owed > 0) throw new Refused('Not your turn.')
  const count = game.count + amount
  return {
    ...game,
    count,
    owed: by === 'you' ? 1 : game.owed - 1,
    status: count >= game.goal ? 'over' : 'playing',
    waiting: by === 'agent' && game.owed > 1 ? game.waiting : null,
  }
}

const S1: TableRef = { userId: 'u1', projectId: 's1' }

function setup(options: { resolveDir?: boolean } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'turn-table-'))
  roots.push(root)
  const woke: MiniAppWakeRequest[] = []
  const wake: Wake = async (request) => {
    woke.push(request)
    return { status: 'delivered' }
  }
  let ids = 0
  const table = createTurnTable<Game>({
    noun: 'board',
    ...(options.resolveDir === false
      ? {}
      : {
          resolveDir: async (_userId: string, projectId: string) => {
            const dir = join(root, projectId)
            mkdirSync(dir, { recursive: true })
            return dir
          },
        }),
    wake,
    now: () => 'T',
    schema: gameSchema,
    initial: () => ({
      id: `g${++ids}`,
      count: 0,
      goal: 10,
      owed: 0,
      status: 'playing',
      waiting: null,
    }),
    owes: (game) => game.status === 'playing' && game.owed > 0,
    key: (game) => `${game.id}:${game.count}`,
    live: (game) => game.status === 'playing',
    agentTurn: (game) => ({ message: `count ${game.count}`, tools: ['toy'] }),
  })
  return { table, woke, root }
}

describe('a new table', () => {
  // Its initial game is dealt at random (a fleet, a hand): the one the board shows before anyone
  // moves is the one the first move plays.
  test('reads as one game until the first move, which plays that game', async () => {
    const { table } = setup()
    const shown = await table.read(S1)
    expect(await table.read(S1)).toEqual(shown)
    const after = await table.personTurn(S1, (game) => add(game, 'you', 2))
    expect(after.id).toBe(shown.id)
  })
})

describe('a person’s turn', () => {
  test('is written first, then the agent is asked once for the position it owes', async () => {
    const { table, woke } = setup()
    const after = await table.personTurn(S1, (game) => add(game, 'you', 2))
    expect(after).toMatchObject({ count: 2, waiting: { status: 'thinking' } })
    expect(woke).toHaveLength(1)
    expect(woke[0]).toEqual({
      userId: 'u1',
      projectId: 's1',
      message: 'count 2',
      tools: ['toy'],
      key: 'g1:2',
    })

    // A second action while the agent is thinking asks nobody; a reminder asks anyway.
    await table.personTurn(S1, (game) => game)
    expect(woke).toHaveLength(1)
    await table.remind(S1)
    expect(woke).toHaveLength(2)
  })

  test('that leaves nothing owed asks nobody', async () => {
    const { table, woke } = setup()
    expect((await table.read(S1)).count).toBe(0)
    await table.personTurn(S1, (game) => ({ ...game, goal: 20 }))
    expect(woke).toHaveLength(0)
  })

  test('a table without per-project storage says it cannot hold the game', async () => {
    const { table } = setup({ resolveDir: false })
    await expect(table.read(S1)).rejects.toThrow(
      'This app keeps no per-project data, so it cannot hold a board.',
    )
  })
})

describe('a table kept while a decision model could hold the other side', () => {
  // A game saved before the agent became the only opponent still says so on disk.
  test('goes to the agent: the person’s move wakes it, and its tools are not refused', async () => {
    const { table, woke, root } = setup()
    mkdirSync(join(root, 's1'), { recursive: true })
    writeFileSync(
      join(root, 's1', 'game.json'),
      JSON.stringify({
        id: 'old',
        count: 0,
        goal: 10,
        owed: 0,
        status: 'playing',
        opponent: 'decision',
        waiting: null,
      }),
    )
    const after = await table.personTurn(S1, (game) => add(game, 'you', 1))
    expect(after).toMatchObject({ id: 'old', count: 1, waiting: { status: 'thinking' } })
    expect(woke).toHaveLength(1)
    const { game } = await table.agentTurn(S1, (current) => add(current, 'agent', 1))
    expect(game).toMatchObject({ count: 2, waiting: null })
  })
})

describe('the agent’s turn', () => {
  test('says whether it answered the board’s own wait', async () => {
    const { table } = setup()
    await table.personTurn(S1, (game) => add(game, 'you', 1))
    const { game, answered } = await table.agentTurn(S1, (current) => add(current, 'agent', 1))
    expect(game).toMatchObject({ count: 2, waiting: null })
    expect(answered).toBe(true)

    await table.personTurn(S1, (current) => ({ ...add(current, 'you', 1), waiting: null }))
    await table.update(S1, (current) => ({ ...current, waiting: null }))
    expect((await table.agentTurn(S1, (current) => add(current, 'agent', 1))).answered).toBe(false)
  })
})
