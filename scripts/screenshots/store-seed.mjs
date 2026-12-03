import { promises as fs } from 'node:fs'
import { api, prepare, verifyDemoRuntime, fixtureFile } from './runtime.mjs'

/**
 * The Store's captures need a home of their own: a person's Store has a few mini apps installed
 * and the rest on offer, while the other scenarios need every one installed. Run this against a
 * capture API started with its own `HOME` (scripts/screenshots/README.md, "Store evidence"). It
 * writes the fixture the runner opens. A fresh profile installs the mini apps the Localix
 * marketplace recommends on its own; only where none did (offline, say) does the seed install the
 * first three on offer by id through the Store, so the fixture names none. It never removes
 * anything.
 */
export const STORE_INSTALL_COUNT = 3

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function miniApps() {
  return (await api('/store/listings?shelf=package:mini-app')).listings
}

/** The ids of the mini apps the capture home has installed. */
export async function installedMiniApps() {
  return (await miniApps())
    .filter((listing) => listing.installs.length > 0 && !listing.job?.error)
    .map((listing) => listing.ref.id)
}

/**
 * The mini app whose page shows what the Store's page is for: pictures and a screen of its own.
 * The first on offer, by id, that has both.
 */
export async function showcaseMiniApp() {
  const ids = (await miniApps()).map((listing) => listing.ref.id).sort()
  for (const id of ids) {
    const detail = await api(`/store/mini-app/${encodeURIComponent(id)}`)
    if (detail.media.length > 0 && detail.components.some((item) => item.kind === 'screen'))
      return id
  }
  throw new Error('No mini app on offer has pictures and a screen to show.')
}

export async function seedStore() {
  const root = await prepare()
  let fixture
  try {
    fixture = JSON.parse(await fs.readFile(fixtureFile, 'utf8'))
  } catch {
    /* First seed. */
  }
  if (!fixture) {
    const projects = await api('/projects')
    const list = Array.isArray(projects) ? projects : projects.projects
    const project =
      list.find((item) => item.workingDir === root) ??
      (await api('/projects', { name: 'Release Studio', workingDir: root }))
    fixture = { root, projectId: project.id }
    await fs.writeFile(fixtureFile, `${JSON.stringify(fixture, null, 2)}\n`)
  }
  // What a fresh profile installs on its own lands within a few seconds of the first read.
  for (let attempt = 0; attempt < 40 && (await installedMiniApps()).length === 0; attempt++)
    await wait(500)
  const before = await miniApps()
  if (!before.some((listing) => listing.installs.length > 0)) {
    const first = before.map((listing) => listing.ref.id).sort()
    for (const id of first.slice(0, STORE_INSTALL_COUNT))
      await api(`/store/mini-app/${encodeURIComponent(id)}/install`, {
        scope: 'user',
        consent: { plan: false },
      })
  }
  // Each install is a job: wait until all of them have landed.
  for (let attempt = 0; attempt < 240; attempt++) {
    if ((await installedMiniApps()).length >= STORE_INSTALL_COUNT) return
    const failed = (await miniApps()).find((listing) => listing.job?.phase === 'failed')
    if (failed) throw new Error(`${failed.ref.id} did not install: ${failed.job.error}`)
    await wait(500)
  }
  throw new Error('The Store fixture installs did not finish')
}

if (import.meta.main) {
  await verifyDemoRuntime()
  await seedStore()
  console.log(`Installed through the Store: ${(await installedMiniApps()).join(', ')}`)
}
