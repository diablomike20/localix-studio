import { promises as fs } from 'node:fs'
import { join } from 'node:path'

import { errorMessage } from '../../lib/errors'
import { isOutdatedApi } from './loadable'
import { MINI_APPS_SUBDIR } from './paths'
import type { MiniAppStore } from './store'
import { ACTIVE_PHASES } from './store-activity'
import type { MiniAppStoreEntry } from './store-entry'
import { readManifest } from './store-offers'

/**
 * INSTALLED MINI APPS BUILT FOR AN API THIS LOCALIX NO LONGER RUNS, updated at start.
 *
 * Such an app does not load (`isOutdatedMiniApp`), so it cannot wait for the six-hourly update: the
 * pass runs when the server starts and installs its marketplace's build for this Localix at once.
 * That build may be published minutes after this Localix is out, so while an app that updates on
 * its own still has none, the pass answers `retry` and the caller runs it again
 * (`bootstrap/background-jobs.ts`, `retryUntilDone`).
 *
 * - **Its own updates only.** Like `updateInstalled`: from the marketplace that installed it, signed
 *   with a key kept for it, and not for an app the person keeps from updating on its own
 *   (`auto-update.ts`); the rest wait for the person's Update in the Store.
 * - **Nothing outdated, nothing read.** The pass looks at the installed manifests first and reads
 *   no marketplace when every app is current.
 * - **Offline is later.** A marketplace that cannot be read may hold an outdated app's offer: the
 *   pass answers `retry`. A failed update keeps the copy before and answers `retry` too.
 */
export function createOutdatedUpdates(deps: {
  store: Pick<MiniAppStore, 'list' | 'install' | 'refresh' | 'settled'>
  homeDir: string
  /** The installed apps the person keeps from updating on their own. */
  autoUpdateOff: () => Promise<ReadonlySet<string>>
  log?: (event: string, detail: Record<string, unknown>) => void
}) {
  const installRoot = join(deps.homeDir, MINI_APPS_SUBDIR)

  /** The installed folders whose manifest names an API this Localix no longer runs. */
  async function outdatedNames(): Promise<string[]> {
    const names = await fs.readdir(installRoot).catch(() => [] as string[])
    const outdated = await Promise.all(
      names.map(async (name) => {
        if (name.startsWith('.')) return false
        const manifest = await readManifest(join(installRoot, name))
        return isOutdatedApi(
          typeof manifest?.apiVersion === 'number' ? manifest.apiVersion : undefined,
        )
      }),
    )
    return names.filter((_, index) => outdated[index])
  }

  /** Its marketplace updates it on its own: signed, and not switched off by the person. */
  const updatesOnItsOwn = (entry: MiniAppStoreEntry, off: ReadonlySet<string>) =>
    entry.signature === 'signed' && !off.has(entry.name)

  return {
    /** One pass: `done` when nothing outdated is left that updates on its own, else `retry`. */
    async run(): Promise<'done' | 'retry'> {
      if ((await outdatedNames()).length === 0) return 'done'
      await deps.store.refresh()
      const off = await deps.autoUpdateOff()
      for (const entry of (await deps.store.list()).entries) {
        if (!entry.installed?.outdated || !entry.update || !updatesOnItsOwn(entry, off)) continue
        if (entry.job && ACTIVE_PHASES.has(entry.job.phase)) continue
        try {
          // The person installed it: updating it needs no new yes (as `updateInstalled`).
          await deps.store.install(entry.id, { acceptUnverified: true })
        } catch (error) {
          deps.log?.('mini_apps.outdated_update_refused', {
            id: entry.id,
            error: errorMessage(error),
          })
        }
      }
      await deps.store.settled()

      const { entries, problems } = await deps.store.list()
      const waiting = (await outdatedNames()).filter((name) => {
        if (off.has(name)) return false
        const held = entries.find((entry) => entry.name === name && entry.installed)
        // No marketplace offers it as this app: one that could not be read may.
        if (!held) return problems.length > 0
        return updatesOnItsOwn(held, off)
      })
      return waiting.length > 0 ? 'retry' : 'done'
    },
  }
}
