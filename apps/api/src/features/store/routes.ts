import { Hono } from 'hono'
import {
  discoverResponseSchema,
  listingsQuerySchema,
  listingsResponseSchema,
  openersQuerySchema,
  openersResponseSchema,
  parseShelf,
  sourceInputSchema,
  sourcePreviewSchema,
  sourceRefSchema,
  sourcesResponseSchema,
  storeActivitySchema,
  updatesApplyResponseSchema,
} from '@localixai/store'

import type { AppContext } from '../../app'
import { defaultErrorHandler } from '../../lib/http'
import { zValidator } from '../../lib/validator'
import { createListingRoutes, storeActor } from './listing-routes'
import type { StoreService } from './service'

/**
 * `/rpc/store` (`docs/internals/store.md`, "Routes"): listings, Discover, a listing's page and
 * plan, the jobs that change an install, sources and activity, across mini apps and plugins. A provider's
 * domain error reaches the client with its own status and code through the one error handler
 * (A7). A write that queues a job answers 202, a switch 204: the `store` poke tells every surface
 * to read again (P11).
 */
export function createStoreRoutes(store: StoreService) {
  const app = new Hono<AppContext>()
  const actor = storeActor

  const routes = app
    .get('/listings', zValidator('query', listingsQuerySchema), async (c) => {
      const { shelf, installed, ...rest } = c.req.valid('query')
      const page = await store.listings(actor(c), {
        ...rest,
        ...(shelf ? { shelf: parseShelf(shelf)! } : {}),
        ...(installed ? { installed: installed === 'true' } : {}),
      })
      return c.json(listingsResponseSchema.parse(page), 200)
    })
    .get('/openers', zValidator('query', openersQuerySchema), async (c) =>
      c.json(
        openersResponseSchema.parse(await store.openers(c.req.valid('query').path, actor(c))),
        200,
      ),
    )
    .get('/discover', async (c) =>
      c.json(discoverResponseSchema.parse(await store.discover(actor(c))), 200),
    )
    .get('/activity', async (c) =>
      c.json(storeActivitySchema.parse(await store.activity(actor(c))), 200),
    )
    .post('/updates/apply', async (c) =>
      c.json(updatesApplyResponseSchema.parse({ queued: await store.applyUpdates(actor(c)) }), 202),
    )
    .get('/sources', async (c) => c.json(sourcesResponseSchema.parse(await store.sources()), 200))
    .post('/sources/preview', zValidator('json', sourceInputSchema), async (c) => {
      const { kind, input } = c.req.valid('json')
      return c.json(sourcePreviewSchema.parse(await store.previewSource(kind, input)), 200)
    })
    .post('/sources/add', zValidator('json', sourceInputSchema), async (c) => {
      const { kind, input } = c.req.valid('json')
      await store.addSource(kind, input)
      return c.body(null, 204)
    })
    .post('/sources/refresh', zValidator('json', sourceRefSchema), async (c) => {
      const { kind, id } = c.req.valid('json')
      await store.refreshSource(kind, id)
      return c.body(null, 204)
    })
    .post('/sources/remove', zValidator('json', sourceRefSchema), async (c) => {
      const { kind, id } = c.req.valid('json')
      await store.removeSource(kind, id)
      return c.body(null, 204)
    })
    // Last: `/:kind/:id` would take any two-segment path above it.
    .route('/', createListingRoutes(store))

  routes.onError(defaultErrorHandler)

  return routes
}
