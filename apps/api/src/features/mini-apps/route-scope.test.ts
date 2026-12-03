import { describe, expect, test } from 'bun:test'

import { resolveMiniAppRouteScope } from './route-scope'

function resolve(query: string) {
  return resolveMiniAppRouteScope({
    userId: 'u1',
    request: new Request(`http://host/rpc/game/state${query}`),
    // The real lookup answers only for the user's own projects; this one only for p1.
    resolveProjectCwd: async (_userId, projectId) => (projectId === 'p1' ? '/work/p1' : null),
    fallbackCwd: '/work/default',
  })
}

describe('the scope a mini app route runs in', () => {
  test('an owned project reaches the mini app, with its working directory', async () => {
    expect(await resolve('?projectId=p1')).toEqual({
      userId: 'u1',
      projectId: 'p1',
      cwd: '/work/p1',
    })
  })

  test('a foreign or deleted project never reaches the mini app', async () => {
    expect(await resolve('?projectId=gone')).toEqual({
      userId: 'u1',
      projectId: '',
      cwd: '/work/default',
    })
  })

  test('no project asked for: the fallback folder and no project', async () => {
    expect(await resolve('')).toEqual({ userId: 'u1', projectId: '', cwd: '/work/default' })
    expect((await resolve('?projectId=%20%20')).projectId).toBe('')
  })
})
