import { apiVersionTooNew } from '../ext/manifest-validate'
import { MINI_APP_API_VERSION } from './contracts-base'
import type { DiscoveredMiniApp } from './folder'

/**
 * May this host RUN this mini app's code — and if not, why?
 *
 * A manifest error blocks it, so does its marketplace taking it back (`revocations.ts`), and so
 * does an `apiVersion` newer than this host implements: a mini
 * app built against a future SDK used to be imported anyway and failed in whatever way its
 * missing contract happened to fail. Every path that imports mini app code asks this. Returns the
 * reason to show, or null. A manifest declaring no `apiVersion` is assumed compatible.
 *
 * An outdated app ({@link isOutdatedMiniApp}) does not run either, but it is no error: it has no
 * reason to show, and the catalog leaves it out of what runs.
 */
export function miniAppLoadBlockReason(app: DiscoveredMiniApp): string | null {
  if (app.error) return app.error
  if (app.revoked) return `Its marketplace took it back: ${app.revoked}`
  return apiVersionTooNew('Mini app', MINI_APP_API_VERSION, app.manifest?.apiVersion)
}

/** The oldest mini app API this host still runs: v3 replaced chat sessions with projects. */
export const OLDEST_RUNNABLE_API = 3

/** Built for an API older than this host still runs; no `apiVersion` is assumed current. */
export const isOutdatedApi = (apiVersion: number | undefined): boolean =>
  apiVersion !== undefined && apiVersion < OLDEST_RUNNABLE_API

/**
 * An installed app built for an API this host no longer runs. v3 took away the chat-scoped modules
 * v1 and v2 apps import, so loaded they failed in their own code. Such an app is neither loaded nor
 * reported: its marketplace's update replaces it (`outdated.ts` takes it at once), and the update
 * loads. A broken or taken-back app is its error first.
 */
export const isOutdatedMiniApp = (app: DiscoveredMiniApp): boolean =>
  !app.error && !app.revoked && isOutdatedApi(app.manifest?.apiVersion)
