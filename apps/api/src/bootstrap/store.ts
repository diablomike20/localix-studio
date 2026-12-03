import { join } from 'node:path'

import type { SearchProvider } from '@localixai/mini-app-sdk/backend'

import { createClaudePluginStoreProvider } from '../features/claude-plugins/provider'
import { createRunClaude, type RunClaude } from '../features/claude-plugins/cli'
import { createMiniAppStoreProvider } from '../features/mini-apps/store-provider'
import type { createMiniAppService } from '../features/mini-apps/service'
import type { RealtimeResource } from '../features/realtime/resources'
import { createStoreIndexRepository } from '../features/store/index-repository'
import { openStoreIndexDatabase } from '../features/store/index-repository-open'
import { createStoreService, type StoreService } from '../features/store/service'
import { localixHome, userHome } from '../lib/env'

/** The Store index's file: derived, so it lives with the caches, not beside the database. */
export const storeIndexFile = (home = localixHome()) => join(home, 'cache', 'store-index.sqlite')

/**
 * The Store and its two providers (`docs/internals/store.md`, "How it works"): mini apps, which
 * Localix installs, and Claude Code plugins, which Claude Code installs through its own commands.
 * Each owner builds the provider for its kind and the Store gets the list (A4); the Store imports
 * no owner. Its `store` search provider goes into the global search registry.
 */
export function createStorePhase(deps: {
  miniAppService: ReturnType<typeof createMiniAppService>
  /** A project's folder: where a plugin installed for that project goes. */
  resolveProjectCwd: (userId: string, projectId: string) => Promise<string | null>
  /** The index file; `:memory:` in a harness. */
  indexFile?: string
  /** Runs `claude`; a harness passes a fake. */
  runClaude?: RunClaude
}): { storeService: StoreService; storeSearchProvider: SearchProvider } {
  const { miniAppService } = deps
  const { db } = openStoreIndexDatabase(deps.indexFile ?? storeIndexFile())
  const storeService = createStoreService({
    providers: [
      createMiniAppStoreProvider({
        store: miniAppService.store,
        marketplaces: miniAppService.marketplaces,
        apps: miniAppService,
        autoUpdate: miniAppService.autoUpdate,
      }),
      createClaudePluginStoreProvider({
        run: deps.runClaude ?? createRunClaude(),
        home: userHome(),
        resolveProjectCwd: deps.resolveProjectCwd,
      }),
    ],
    index: createStoreIndexRepository(db),
  })
  return { storeService, storeSearchProvider: storeService.searchProvider }
}

/**
 * A poke the relay sends for an owner's change notice: when it names the Store, the Store's index
 * is out of date too, so it is synced again (a removal in Settings, a catalog added).
 */
export function invalidateStoreOn(
  store: Pick<StoreService, 'invalidate'>,
  publish: (userId: string, resources: RealtimeResource[]) => void,
) {
  return (userId: string, resources: RealtimeResource[]) => {
    if (resources.includes('store')) store.invalidate()
    publish(userId, resources)
  }
}
