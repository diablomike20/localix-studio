import { describe, expect, test } from 'bun:test'

import { workspaceCapabilities } from './mini-app-workspace-capabilities'

const capabilities = () =>
  workspaceCapabilities({
    listProjects: async () => {
      throw new Error('database closed')
    },
    resolveProjectCwd: async (_userId, projectId) => (projectId === 'p1' ? '/work/p1' : null),
  })

describe('the workspace seams a mini app backend holds', () => {
  test('projects resolve by id, and a failed listing reads as none', async () => {
    const { workspaceScope, workspaces } = capabilities()
    expect(await workspaceScope!.resolveProjectRoot('u1', 'p1')).toBe('/work/p1')
    expect(await workspaces!.resolveProjectDirectory('u1', 'gone')).toBeNull()
    expect(await workspaces!.listProjects('u1')).toEqual([])
  })
})
