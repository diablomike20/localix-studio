import { describe, expect, test } from 'bun:test'
import { generateKeyPairSync } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { MINI_APP_MANIFEST_FILE } from '@localixai/mini-app-sdk/app-manifest'
import { publicKeyOf } from '@localixai/mini-app-sdk/marketplace-signature'
import { tempDirPerTest } from '@localixai/testing'

import {
  hostedMiniAppMarketplace,
  marketplaceSource,
  memoryTrust,
} from '../../testing/mini-app-marketplace'
import { MINI_APP_API_VERSION } from './contracts-base'
import { createOutdatedUpdates } from './outdated'
import { createMiniAppStore } from './store'

const root = tempDirPerTest('mini-app-outdated-')

/**
 * Kanban from the Localix marketplace, installed by a Localix that ran API v2; this Localix runs
 * only the current API. The marketplace still offers the v2 build until a test publishes another.
 */
async function setup(opts: { signed?: boolean; off?: string[]; offline?: boolean } = {}) {
  const home = join(root(), 'home')
  const key = generateKeyPairSync('ed25519').privateKey
  const marketplace = hostedMiniAppMarketplace([{ name: 'kanban', version: '1.0.0' }], {
    name: 'localix',
    owner: 'Localix',
    ...(opts.signed === false ? {} : { signWith: [key] }),
  })
  const net = { online: true }
  const store = createMiniAppStore({
    homeDir: home,
    sources: () => [
      marketplaceSource(marketplace, {
        vouches: true,
        builtIn: true,
        ...(opts.signed === false ? {} : { pinned: [publicKeyOf(key)] }),
      }),
    ],
    trust: memoryTrust(),
    onInstalled: async () => {},
    fetchImpl: ((input, init) => {
      if (!net.online) throw new Error('offline')
      return marketplace.fetchImpl(input, init)
    }) as typeof fetch,
  })
  await store.install('kanban')
  await store.settled()
  const manifestPath = join(home, '.localix', 'mini-apps', 'kanban', MINI_APP_MANIFEST_FILE)
  await fs.writeFile(
    manifestPath,
    JSON.stringify({ name: 'kanban', version: '1.0.0', apiVersion: 2 }),
  )
  Object.assign(marketplace.app('kanban'), { apiVersion: 2 })
  marketplace.fetched.length = 0
  const pass = () =>
    createOutdatedUpdates({
      store,
      homeDir: home,
      autoUpdateOff: async () => new Set(opts.off ?? []),
    }).run()
  const installedCopy = async () => JSON.parse(await fs.readFile(manifestPath, 'utf8'))
  /** The marketplace publishes the build for this Localix's API. */
  const publish = () =>
    Object.assign(marketplace.app('kanban'), { version: '2.0.0', apiVersion: MINI_APP_API_VERSION })
  return { net, marketplace, manifestPath, pass, installedCopy, publish }
}

describe('installed mini apps built for an API this Localix no longer runs', () => {
  test('nothing outdated installed: the pass is done without reading a marketplace', async () => {
    const { marketplace, manifestPath, pass } = await setup()
    await fs.writeFile(
      manifestPath,
      JSON.stringify({ name: 'kanban', version: '1.0.0', apiVersion: MINI_APP_API_VERSION }),
    )
    expect(await pass()).toBe('done')
    expect(marketplace.fetched).toEqual([])
  })

  test('wait while the marketplace offers only the old build, and update at once when the new one is out', async () => {
    const { pass, installedCopy, publish } = await setup()
    expect(await pass()).toBe('retry')
    expect(await installedCopy()).toEqual(expect.objectContaining({ version: '1.0.0' }))
    publish()
    expect(await pass()).toBe('done')
    expect(await installedCopy()).toEqual(
      expect.objectContaining({ version: '2.0.0', apiVersion: MINI_APP_API_VERSION }),
    )
  })

  test('a marketplace that cannot be read now is tried again', async () => {
    const { net, pass, publish } = await setup()
    publish()
    net.online = false
    expect(await pass()).toBe('retry')
    net.online = true
    expect(await pass()).toBe('done')
  })

  test('one the person keeps from updating on its own is left for their Update', async () => {
    const { pass, installedCopy, publish } = await setup({ off: ['kanban'] })
    publish()
    expect(await pass()).toBe('done')
    expect(await installedCopy()).toEqual(expect.objectContaining({ version: '1.0.0' }))
  })

  test('one from a marketplace that is not signed waits for the person’s Update', async () => {
    const { pass, installedCopy, publish } = await setup({ signed: false })
    publish()
    expect(await pass()).toBe('done')
    expect(await installedCopy()).toEqual(expect.objectContaining({ version: '1.0.0' }))
  })
})
