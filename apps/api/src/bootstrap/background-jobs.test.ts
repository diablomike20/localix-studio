import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'

import { tempDirPerTest } from '@localixai/testing'
import { CompiledQuery, sql } from 'kysely'

import { createDatabase } from '../db/connection'
import { maintainStorage, startBackgroundJobs } from './background-jobs'

const quiet = { info: () => {}, warn: () => {} }
const dir = tempDirPerTest('background-jobs-')

const pragma = async (db: ReturnType<typeof createDatabase>, name: string) => {
  const { rows } = await sql<Record<string, number>>`${sql.raw(`PRAGMA ${name}`)}`.execute(db)
  return Object.values(rows[0] ?? {})[0]
}

describe('the database file gives back what was deleted', () => {
  test('after a big delete, a maintenance pass leaves no free pages behind', async () => {
    const db = createDatabase({ filename: join(dir(), 'localix.db') })
    await db.executeQuery(CompiledQuery.raw('create table big (text text)'))
    await db.executeQuery(
      CompiledQuery.raw(
        'with recursive n(i) as (select 1 union all select i + 1 from n where i < 2000) insert into big select hex(randomblob(512)) from n',
      ),
    )
    await db.executeQuery(CompiledQuery.raw('drop table big'))
    expect(await pragma(db, 'freelist_count')).toBeGreaterThan(0)
    await maintainStorage(db, quiet)
    expect(await pragma(db, 'auto_vacuum')).toBe(2)
    expect(await pragma(db, 'freelist_count')).toBe(0)
    await db.destroy()
  })
})

describe('the background jobs', () => {
  const start = (nonessentialTraffic: boolean, outdated: ('done' | 'retry')[] = ['done']) => {
    const every: { ms: number; name: string }[] = []
    const idle: string[] = []
    const calls: string[] = []
    const retries: (() => void)[] = []
    startBackgroundJobs({
      db: createDatabase(),
      logger: quiet,
      userId: 'u1',
      signal: new AbortController().signal,
      nonessentialTraffic,
      miniApps: {
        updateInstalled: async () => {
          calls.push('mini-app updates')
          return []
        },
        installRecommended: async () => {
          calls.push('recommended')
          return 'done' as const
        },
        updateOutdated: async () => {
          calls.push('outdated')
          return outdated.shift() ?? 'done'
        },
      },
      store: {
        refreshSources: async () => {
          calls.push('store sources')
        },
      },
      every: (name, ms, run) => {
        every.push({ name, ms })
        void run()
      },
      idle: (tasks) => idle.push(...tasks.map((task) => task.name)),
      retryLater: (run, _ms) => void retries.push(run),
    })
    return { every, idle, calls, retries }
  }

  test('keep installed mini apps, the Store and the database current, each on its own clock', () => {
    const { every, idle } = start(true)
    const HOUR = 60 * 60 * 1000
    expect(every).toEqual([
      { name: 'mini_app_updates', ms: 6 * HOUR },
      { name: 'store_sources', ms: 6 * HOUR },
      { name: 'storage_maintenance', ms: 24 * HOUR },
    ])
    expect(idle).toEqual(['recommended_mini_apps', 'storage_maintenance'])
  })

  test("leave the Store's sources alone when the person asked for no nonessential traffic", () => {
    const { every, calls } = start(false)
    expect(every.map((job) => job.name)).toEqual(['mini_app_updates', 'storage_maintenance'])
    expect(calls).not.toContain('store sources')
  })

  // A Localix that no longer runs the API its installed apps were built for updates them at start,
  // not six hours later; while their marketplace has not published the new builds yet, it asks
  // again, so they arrive minutes after they are out.
  test('update apps built for an API this Localix no longer runs at start, and again until done', async () => {
    const turn = () => new Promise((resolve) => setTimeout(resolve, 0))
    const { calls, retries } = start(true, ['retry', 'done'])
    await turn()
    expect(calls.filter((call) => call === 'outdated')).toHaveLength(1)
    expect(retries).toHaveLength(1)
    retries.shift()!()
    await turn()
    expect(calls.filter((call) => call === 'outdated')).toHaveLength(2)
    expect(retries).toHaveLength(0)
  })
})
