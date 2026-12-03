import { describe, expect, test } from 'bun:test'
import { Hono } from 'hono'

import type { AppContext } from '../../app'
import { createTerminalRoutes } from './routes'
import type { TerminalService } from './service'

function app(service: TerminalService) {
  return new Hono<AppContext>()
    .use(async (c, next) => {
      c.set('userId', 'u1')
      await next()
    })
    .route('/', createTerminalRoutes(service))
}

const spawn = (body: Record<string, unknown>) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})

describe('there is no unbound terminal', () => {
  // A PTY opened in $HOME bound to no project is closed by nothing: both endpoints refuse a
  // request that names none, before spawning.
  test('a spawn that names no project is rejected and spawns nothing', async () => {
    let spawned = 0
    const service = {
      spawnCommand: async () => {
        spawned += 1
        throw new Error('must not spawn')
      },
    } as unknown as TerminalService
    const res = await app(service).request('/spawn', spawn({ command: 'bun dev' }))
    expect(res.status).toBe(400)
    expect(spawned).toBe(0)
  })

  test('opening a terminal that names no project is rejected and opens nothing', async () => {
    let opened = 0
    const service = {
      open: async () => {
        opened += 1
        throw new Error('must not open')
      },
    } as unknown as TerminalService
    const res = await app(service).request('/', spawn({}))
    expect(res.status).toBe(400)
    expect(opened).toBe(0)
  })
})

test('the spawn request preserves the launch directory instead of stripping it', async () => {
  let received: unknown
  const service = {
    spawnCommand: async (_userId: string, input: unknown) => {
      received = input
      return { id: 'pty-cwd', onExit() {} }
    },
  } as unknown as TerminalService
  const response = await app(service).request(
    '/spawn',
    spawn({ projectId: 's1', command: 'bun dev', cwd: '/work/frontend' }),
  )
  expect(response.status).toBe(201)
  expect(received).toMatchObject({ projectId: 's1', command: 'bun dev', cwd: '/work/frontend' })
})
