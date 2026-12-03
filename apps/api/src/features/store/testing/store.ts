import type { StoreProvider } from '@localixai/store'

import { createStoreIndexRepository } from '../index-repository'
import { openStoreIndexDatabase } from '../index-repository-open'
import { createStoreService } from '../service'
import { TEST_NOW } from './index'

/** A Store as `bootstrap/` builds one, in memory: its index over these providers. */
export function makeStore(
  providers: readonly StoreProvider[],
  opts: {
    /** The clock the Store reads; `TEST_NOW` when absent. */
    now?: () => number
  } = {},
) {
  const { db, close } = openStoreIndexDatabase(':memory:')
  const index = createStoreIndexRepository(db)
  const store = createStoreService({ providers, index, now: opts.now ?? (() => TEST_NOW) })
  return { store, index, close }
}
