import { describe, expect, test } from 'bun:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { MiniAppHostServices } from '@localixai/mini-app-sdk/backend'

import { makeContext } from './native-context'

const storage = (label: string) => ({
  resolveDataDir: async (userId: string, projectId: string) => `${label}:${userId}:${projectId}`,
})
const context = (host?: MiniAppHostServices) =>
  makeContext(
    'sample-app',
    '/mini-apps/sample',
    {},
    () => {},
    '/work',
    'u1',
    join(tmpdir(), 'localix-native-project-storage-home'),
    host,
  )

describe('project storage on the mini app context', () => {
  test('the load carries the host’s own, so tools and routes resolve through one owner', async () => {
    const ctx = context({ projectStorage: storage('boot') } as MiniAppHostServices)
    expect(await ctx.projectStorage?.resolveDataDir('u1', 's1')).toBe('boot:u1:s1')
  })

  test('a load given neither has none, and says so by its absence', () => {
    expect(context().projectStorage).toBeUndefined()
  })
})
