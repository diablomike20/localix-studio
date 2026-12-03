import { expect, test } from 'bun:test'
import { tempDirPerTest } from '@localixai/testing'

import { createDatabase, destroyDatabase } from '../../db/connection'
import { migrateToLatest } from '../../db/migrator'
import { createCoreChangeFeed } from '../changes/core-entities'
import { createProjectsService } from '../projects/service'
import { createRelay } from './relay'
import { createWorkspaceStream } from './workspace-stream'

const folder = tempDirPerTest('workspace-sync-')

/**
 * Two windows of one person stay in step through the path the composition root builds: the owner
 * writes and announces on the core feed, the relay pokes every window of that person, and each
 * window re-reads. Another person's windows hear nothing.
 */
test('two windows of the owner are poked alike for a project created, renamed and deleted; another user is isolated', async () => {
  const db = createDatabase()
  await migrateToLatest(db)
  const feed = createCoreChangeFeed(db)
  const stream = createWorkspaceStream()
  const relay = createRelay({
    defaultUserId: 'owner',
    publish: (userId, resources) =>
      stream.publishToUser(userId, { type: 'resources.changed', resources }),
  })
  await feed.subscribe('relay', relay.handlers, { kind: 'projector' })
  const windows: { project: string | null; event: unknown }[][] = [[], [], []]
  const stops = windows.map((frames, n) =>
    stream.subscribe(n === 2 ? 'other' : 'owner', (project, data) =>
      frames.push({ project, event: JSON.parse(data) }),
    ),
  )
  const projects = createProjectsService({ db })
  try {
    const project = await projects.createProject('owner', { name: 'Shared', workingDir: folder() })
    await feed.settle()
    await projects.updateProject('owner', project.id, { name: 'Renamed' })
    await feed.settle()
    const listed = async () => (await projects.listProjects('owner')).projects
    expect((await listed()).find((p) => p.id === project.id)?.name).toBe('Renamed')
    await projects.deleteProject('owner', project.id)
    await feed.settle()

    const poke = { project: null, event: { type: 'resources.changed', resources: ['projects'] } }
    // At least create, rename and delete; the list may also have minted the default project.
    expect(windows[0]!.length).toBeGreaterThanOrEqual(3)
    expect(new Set(windows[0]!.map((frame) => JSON.stringify(frame)))).toEqual(
      new Set([JSON.stringify(poke)]),
    )
    expect(windows[1]).toEqual(windows[0]!)
    expect(windows[2]).toEqual([])
    expect((await listed()).some((p) => p.id === project.id)).toBe(false)
  } finally {
    stops.forEach((stop) => stop())
    await feed.close()
    await destroyDatabase(db)
  }
})
