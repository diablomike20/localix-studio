import { describe, expect, test } from 'bun:test'
import { Hono } from 'hono'

import type { AppContext } from '../../app'
import { __resetCapabilityRevision, bumpCapabilityRevision } from '../capabilities/revision'
import { createMiniAppRoutes, type MiniAppRoutesService } from './routes'

/** The one read every mini app surface of a project is built from. */
function app(asked: unknown[]) {
  const service = {
    contributions: async (userId: string, opts: { projectId: string }) => {
      asked.push({ userId, ...opts })
      return { miniApps: [], views: [] }
    },
  } as unknown as MiniAppRoutesService
  const root = new Hono<AppContext>()
  root.use('*', async (c, next) => {
    c.set('userId', 'u1')
    await next()
  })
  root.route('/rpc/mini-apps', createMiniAppRoutes(service))
  return root
}

describe('GET /rpc/mini-apps/contributions', () => {
  test('answers the project asked for, with the revision a change moves', async () => {
    __resetCapabilityRevision(4)
    const asked: unknown[] = []
    const root = app(asked)
    const first = await root.request('/rpc/mini-apps/contributions?projectId=p1')
    expect(first.status).toBe(200)
    expect(await first.json()).toEqual({
      projectId: 'p1',
      revision: 4,
      miniApps: [],
      views: [],
    })
    bumpCapabilityRevision()
    const second = await root.request('/rpc/mini-apps/contributions?projectId=p1')
    expect(((await second.json()) as { revision: number }).revision).toBe(5)
    expect(asked).toEqual([
      { userId: 'u1', projectId: 'p1' },
      { userId: 'u1', projectId: 'p1' },
    ])
  })

  test('with no project, the person-wide scope is read', async () => {
    const asked: unknown[] = []
    await app(asked).request('/rpc/mini-apps/contributions')
    expect(asked).toEqual([{ userId: 'u1', projectId: '' }])
  })
})
