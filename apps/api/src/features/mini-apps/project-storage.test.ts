import { afterEach, describe, expect, test } from 'bun:test'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  discardProjectData,
  listMiniAppProjectDataDirs,
  miniAppProjectDataDir,
  resolveMiniAppProjectDataDir,
  projectDataRoot,
  sweepOrphanProjectData,
} from './project-storage'

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})
const tempRoot = () => {
  const root = mkdtempSync(join(tmpdir(), 'project-data-'))
  roots.push(root)
  return root
}
const allow = async () => undefined

describe('mini app project storage', () => {
  test('keeps each mini app’s data under its own project, outside any sandbox', () => {
    expect(miniAppProjectDataDir('sample-app', 'LOCALIX-42')).toEndWith(
      '/.localix/project-data/LOCALIX-42/sample-app',
    )
    // An id can never step outside its own folder.
    expect(miniAppProjectDataDir('sample-app', 'a/../b', '/r')).toBe('/r/a%2F..%2Fb/sample-app')
    expect(() => miniAppProjectDataDir('Bad Name', 's1')).toThrow('Invalid mini app name')
  })

  test('authorizes ownership before creating or returning a directory', async () => {
    const root = tempRoot()
    const calls: string[] = []
    const refused = resolveMiniAppProjectDataDir({
      app: 'sample-app',
      userId: 'user-a',
      projectId: 'foreign',
      authorize: async (...args) => {
        calls.push(args.join(':'))
        throw new Error('Project not found')
      },
      root,
    })
    await expect(refused).rejects.toThrow('Project not found')
    expect(calls).toEqual(['user-a:foreign'])
    expect(existsSync(join(root, 'foreign'))).toBe(false)
  })

  test('deleting projects removes every mini app’s data for exactly those projects', async () => {
    const root = tempRoot()
    const dir = (app: string, project: string) =>
      resolveMiniAppProjectDataDir({
        app,
        userId: 'u',
        projectId: project,
        authorize: allow,
        root,
      })
    for (const [app, project] of [
      ['sample-app', 'root'],
      ['other-app', 'root'],
      ['sample-app', 'child'],
      ['sample-app', 'other'],
    ] as const)
      writeFileSync(join(await dir(app, project), 'game.json'), '{}')

    await discardProjectData(['root', 'child'], root)

    expect(existsSync(join(root, 'root'))).toBe(false)
    expect(existsSync(join(root, 'child'))).toBe(false)
    expect(existsSync(join(root, 'other', 'sample-app', 'game.json'))).toBe(true)
  })

  test('a project that never stored anything deletes cleanly', async () => {
    await expect(discardProjectData(['never-used'], tempRoot())).resolves.toBeUndefined()
  })
})

describe('the startup sweep', () => {
  test('an alternate database cannot sweep data belonging to another database', async () => {
    const parent = tempRoot()
    const first = projectDataRoot(join(parent, 'first.db'))
    const second = projectDataRoot(join(parent, 'second.db'))
    expect(first).not.toBe(second)
    expect(first).not.toBe(projectDataRoot())

    for (const root of [first, second]) {
      const dir = await resolveMiniAppProjectDataDir({
        app: 'sample-app',
        userId: 'u',
        projectId: 'same-id',
        authorize: allow,
        root,
      })
      writeFileSync(join(dir, 'game.json'), '{"score":42}')
    }
    await sweepOrphanProjectData({ existing: async () => new Set(), root: first })
    expect(existsSync(join(first, 'same-id'))).toBe(false)
    expect(existsSync(join(second, 'same-id', 'sample-app', 'game.json'))).toBe(true)
  })

  async function seeded(...projects: string[]) {
    const root = tempRoot()
    for (const project of projects) {
      const dir = await resolveMiniAppProjectDataDir({
        app: 'sample-app',
        userId: 'u',
        projectId: project,
        authorize: allow,
        root,
      })
      writeFileSync(join(dir, 'game.json'), '{}')
    }
    return root
  }

  test('removes the folders of projects that no longer exist, and keeps the live ones', async () => {
    const root = await seeded('live', 'gone', 'a/b')
    const removed = await sweepOrphanProjectData({
      existing: async () => new Set(['live']),
      root,
    })
    expect(removed.sort()).toEqual(['a/b', 'gone'])
    expect(existsSync(join(root, 'live', 'sample-app', 'game.json'))).toBe(true)
    expect(existsSync(join(root, 'gone'))).toBe(false)
  })

  test('a failed lookup removes nothing: not knowing is not proof a project is gone', async () => {
    const root = await seeded('live', 'gone')
    const sweep = sweepOrphanProjectData({
      existing: async () => {
        throw new Error('database busy')
      },
      root,
    })
    await expect(sweep).rejects.toThrow('database busy')
    expect(existsSync(join(root, 'gone'))).toBe(true)
  })

  test('no folder yet: nothing to ask the database', async () => {
    let asked = false
    const removed = await sweepOrphanProjectData({
      existing: async () => {
        asked = true
        return new Set()
      },
      root: join(tempRoot(), 'missing'),
    })
    expect(removed).toEqual([])
    expect(asked).toBe(false)
  })
})

describe('listMiniAppProjectDataDirs', () => {
  test("lists only the projects holding this mini app's folder, creating nothing", async () => {
    const root = tempRoot()
    const allow = async () => {}
    for (const projectId of ['a/1', 'b'])
      await resolveMiniAppProjectDataDir({
        app: 'board',
        userId: 'u',
        projectId,
        authorize: allow,
        root,
      })
    await resolveMiniAppProjectDataDir({
      app: 'notes',
      userId: 'u',
      projectId: 'c',
      authorize: allow,
      root,
    })
    const listed = await listMiniAppProjectDataDirs('board', root)
    expect(listed.map((entry) => entry.projectId).sort()).toEqual(['a/1', 'b'])
    expect(listed.find((entry) => entry.projectId === 'b')?.dir).toBe(
      miniAppProjectDataDir('board', 'b', root),
    )
    expect(existsSync(miniAppProjectDataDir('board', 'c', root))).toBe(false)
    expect(await listMiniAppProjectDataDirs('board', join(root, 'missing'))).toEqual([])
  })
})
