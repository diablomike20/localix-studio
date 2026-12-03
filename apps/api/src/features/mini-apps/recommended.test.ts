import { describe, expect, test } from 'bun:test'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { tempDirPerTest } from '@localixai/testing'

import {
  hostedMiniAppMarketplace,
  marketplaceSource,
  memoryTrust,
} from '../../testing/mini-app-marketplace'
import { MINI_APP_API_VERSION } from './contracts-base'
import { createRecommendedInstalls } from './recommended'
import { createMiniAppStore } from './store'

const root = tempDirPerTest('mini-app-recommended-')

/** The Localix marketplace: four apps, three of them installed by default. */
async function setup(apiVersion?: number) {
  const home = join(root(), 'home')
  const marketplace = hostedMiniAppMarketplace(
    ['habits', 'diary', 'tasks', 'atlas'].map((name) => ({
      name,
      installByDefault: name !== 'atlas',
      ...(apiVersion ? { apiVersion } : {}),
    })),
    { name: 'localix', owner: 'Localix' },
  )
  const net = { online: true }
  const store = createMiniAppStore({
    homeDir: home,
    sources: () => [marketplaceSource(marketplace, { vouches: true, builtIn: true })],
    trust: memoryTrust(),
    onInstalled: async () => {},
    fetchImpl: ((input, init) => {
      if (!net.online) throw new Error('offline')
      return marketplace.fetchImpl(input, init)
    }) as typeof fetch,
  })
  const pass = () => createRecommendedInstalls({ store, homeDir: home, userId: 'u1' }).run()
  const installed = async () =>
    (await store.list()).entries.filter((entry) => entry.installed).map((entry) => entry.name)
  return { home, net, marketplace, store, pass, installed }
}

describe('mini apps installed by default on a new installation', () => {
  test('are installed on the first start without asking, and only once', async () => {
    const { pass, installed } = await setup()
    expect(await pass()).toBe('done')
    expect(await installed()).toEqual(['diary', 'habits', 'tasks'])
    expect(await pass()).toBe('done')
    expect(await installed()).toEqual(['diary', 'habits', 'tasks'])
  })

  test('one the person removed is never added again', async () => {
    const { home, pass, installed } = await setup()
    await pass()
    await fs.rm(join(home, '.localix', 'mini-apps', 'tasks'), { recursive: true })
    expect(await pass()).toBe('done')
    expect(await installed()).toEqual(['diary', 'habits'])
  })

  test('offline, nothing is installed and the pass asks to run again; online it installs', async () => {
    const { net, pass, installed } = await setup()
    net.online = false
    expect(await pass()).toBe('retry')
    net.online = true
    expect(await installed()).toEqual([])
    expect(await pass()).toBe('done')
    expect(await installed()).toEqual(['diary', 'habits', 'tasks'])
  })

  // The marketplace may publish the builds for this Localix's API minutes after it is out: until
  // then a new installation waits for them, and takes them once they are there.
  test('while the marketplace offers only builds for an older API, it waits and installs them once published', async () => {
    const { marketplace, pass, installed } = await setup(2)
    expect(await pass()).toBe('retry')
    expect(await installed()).toEqual([])
    for (const app of marketplace.apps) Object.assign(app, { apiVersion: MINI_APP_API_VERSION })
    expect(await pass()).toBe('done')
    expect(await installed()).toEqual(['diary', 'habits', 'tasks'])
  })

  test('an installation that already has mini apps never gets them, even once they are built for this API', async () => {
    const { marketplace, store, pass, installed } = await setup(2)
    for (const app of marketplace.apps) Object.assign(app, { apiVersion: MINI_APP_API_VERSION })
    await store.install('atlas')
    await store.settled()
    for (const app of marketplace.apps) Object.assign(app, { apiVersion: 2 })
    expect(await pass()).toBe('done')
    for (const app of marketplace.apps) Object.assign(app, { apiVersion: MINI_APP_API_VERSION })
    expect(await pass()).toBe('done')
    expect(await installed()).toEqual(['atlas'])
  })

  test('an installation that already has mini apps is not a first start: nothing is added', async () => {
    const { store, pass, installed } = await setup()
    await store.install('atlas')
    await store.settled()
    expect(await pass()).toBe('done')
    expect(await installed()).toEqual(['atlas'])
  })

  test('a folder of the person’s own by such a name is left as it is', async () => {
    const { home, pass } = await setup()
    const own = join(home, '.localix', 'mini-apps', 'tasks-own')
    await fs.mkdir(own, { recursive: true })
    // The person's folder is named tasks; it carries no install record.
    await fs.rename(own, join(home, '.localix', 'mini-apps', 'tasks'))
    await fs.writeFile(join(home, '.localix', 'mini-apps', 'tasks', 'notes.txt'), 'mine')
    expect(await pass()).toBe('done')
    expect(await fs.readdir(join(home, '.localix', 'mini-apps', 'tasks'))).toEqual(['notes.txt'])
  })
})
