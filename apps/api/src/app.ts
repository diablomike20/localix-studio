/**
 * THE API'S ROUTES, composed from the services the bootstrap built.
 *
 * Studio runs no agent of its own: chats are localixd's, carried by the realtime socket's chat
 * frames (`features/localixd`). What stays here is the workspace around them — projects, files,
 * terminals, language servers, previews, the store, mini apps, secrets, notifications — and the
 * MCP endpoint through which every chat's harness reaches the mini apps' tools.
 */
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

import type { HostRouteContext } from '@localixai/mini-app-sdk/backend'
import { Hono } from 'hono'

import { createProjectFilesRoutes } from './features/files/routes'
import type { ProjectFilesService } from './features/files/service'
import { createMediaRoutes } from './features/media/routes'
import { MEDIA_SERVE_PREFIX } from './features/media/serve-path'
import type { MediaStore } from './features/media/store'
import {
  holdMiniAppRoutesUntilWired,
  type MiniAppRouteHost,
} from './features/mini-apps/mini-app-route-boot-hold'
import { createMiniAppRoutes, type MiniAppRoutesService } from './features/mini-apps/routes'
import { createNotificationRoutes, type NotificationJournal } from './features/notifications'
import { getNativeBrowserProbeJs, getPreviewProbeJs } from './features/preview/probe-inject'
import { createPreviewRoutes } from './features/preview/routes'
import { createProjectsRoutes, type ProjectsRoutesService } from './features/projects/routes'
import { createRealtimeRoute, type RealtimeDeps } from './features/realtime/ws'
import { createSearchRoutes } from './features/search/routes'
import type { SearchService } from './features/search/service'
import { createSecretsRoutes } from './features/secrets/routes'
import type { SecretsService } from './features/secrets/service'
import { createShellCommandRoutes } from './features/shell-command/routes'
import type { ShellCommandService } from './features/shell-command/service'
import { createStoreRoutes } from './features/store/routes'
import type { StoreService } from './features/store/service'
import { createSystemRoutes } from './features/system/routes'
import type { SystemService } from './features/system/service'
import { createTerminalRoutes } from './features/terminal/routes'
import type { TerminalService } from './features/terminal/service'
import { createTerminalStreamRoute } from './features/terminal/ws'
import { createUserRoutes, type UserRoutesService } from './features/user/routes'
import { createHealthRoutes } from './health'
import { createRootErrorHandler, jsonError } from './lib/http'
import {
  createLocalOriginBoundary,
  createLocalOriginPolicy,
  type LocalOriginPolicy,
} from './lib/local-origin-guard'
import type { Logger } from './lib/logger'
import { createRequestBoundary } from './lib/request-boundary'
import { createUiStaticHandler } from './lib/ui-static'

export type AppContext = HostRouteContext

export interface AppDeps {
  runtimeInfo?: {
    instanceId: string
    startedAt: string
    databaseId?: string
    isDraining?: () => boolean
  }
  logger: Logger
  defaultUserId: string
  projectsService: ProjectsRoutesService
  files: ProjectFilesService
  userService: UserRoutesService
  notifications: NotificationJournal
  mediaStore: MediaStore
  systemService: SystemService
  shellCommandService: ShellCommandService
  secretsService: SecretsService
  searchService: SearchService
  terminalService: TerminalService
  storeService: StoreService
  miniAppService: MiniAppRoutesService
  miniAppBackendHost?: MiniAppRouteHost
  /** The MCP endpoint of the mini apps' tools, handed to every chat's harness. */
  mcp?: Hono
  realtime: Omit<RealtimeDeps, 'logger'>
  uiDir?: string
  originPolicy?: LocalOriginPolicy
}

export function createApp(deps: AppDeps) {
  const app = new Hono<AppContext>()

  // FIRST, before every route (websocket upgrades and mini app routes included): a foreign page or
  // a DNS-rebound name must never reach a handler — see `lib/local-origin-guard.ts`. Absent a
  // policy (lightweight harnesses) the strictest one applies: packaged origins only.
  const originPolicy =
    deps.originPolicy ?? createLocalOriginPolicy({ servesUi: Boolean(deps.uiDir) })
  app.use('*', ...createLocalOriginBoundary(originPolicy, deps.logger))
  // The MCP endpoint answers a harness, not a page: it carries its own bearer token and no
  // browser origin, so it is mounted before the request boundary that expects one.
  if (deps.mcp) app.route('/mcp', deps.mcp)
  app.use('*', createRequestBoundary(deps.defaultUserId, deps.logger))

  // A mini app's own routes (`/rpc/<id>`), read from the backend host per request so a toggle
  // needs no restart; a request before the first reconcile waits for it instead of a 404.
  if (deps.miniAppBackendHost) app.use('*', holdMiniAppRoutesUntilWired(deps.miniAppBackendHost))

  app.route('/', createHealthRoutes(deps.runtimeInfo))

  const routes = app
    .route('/rpc/projects', createProjectsRoutes(deps.projectsService))
    .route('/rpc', createProjectFilesRoutes(deps.files))
    .route('/rpc/user', createUserRoutes(deps.userService))
    .route('/rpc/notifications', createNotificationRoutes(deps.notifications))
    .route(MEDIA_SERVE_PREFIX, createMediaRoutes(deps.mediaStore))
    .route('/rpc/system', createSystemRoutes(deps.systemService))
    .route('/rpc/shell-command', createShellCommandRoutes(deps.shellCommandService))
    .route('/rpc/secrets', createSecretsRoutes(deps.secretsService))
    .route('/rpc/search', createSearchRoutes(deps.searchService))
    .route('/rpc/terminal', createTerminalRoutes(deps.terminalService))
    .route(
      '/rpc/preview',
      createPreviewRoutes({
        resolveProjectDir: (...args) => deps.files.resolveProjectDir(...args),
      }),
    )
    .route('/rpc/store', createStoreRoutes(deps.storeService))
    .route('/rpc/mini-apps', createMiniAppRoutes(deps.miniAppService))
    .get(
      '/rpc/terminal/:id/stream',
      createTerminalStreamRoute({ service: deps.terminalService, logger: deps.logger }),
    )
    .get('/rpc/ws', createRealtimeRoute({ ...deps.realtime, logger: deps.logger }))

  routes.get('/vf/probe.js', async (c) => {
    try {
      return c.body(await getPreviewProbeJs(), 200, {
        'content-type': 'application/javascript; charset=utf-8',
        'cache-control': 'no-store',
      })
    } catch {
      return c.body('/* visual-feedback probe failed to build */', 200, {
        'content-type': 'application/javascript; charset=utf-8',
      })
    }
  })
  routes.get('/vf/native-probe.js', async (c) => {
    try {
      return c.body(await getNativeBrowserProbeJs(), 200, {
        'content-type': 'application/javascript; charset=utf-8',
        'cache-control': 'no-store',
      })
    } catch {
      return c.text('Native browser probe unavailable', 503)
    }
  })

  if (deps.uiDir) {
    const uiRoot = resolve(deps.uiDir)
    if (!existsSync(join(uiRoot, 'index.html'))) {
      deps.logger.error({
        event: 'ui.dir.missing_index',
        uiDir: uiRoot,
        hint: 'Build the UI first: `cd apps/ui && bun run build` (or build the desktop app: `bun run build:desktop`).',
      })
    }
    routes.use('*', createUiStaticHandler(uiRoot))
  }

  routes.notFound((c) => jsonError(c, 404, 'not_found', 'Route not found'))
  routes.onError(createRootErrorHandler(deps.logger))

  return routes
}

export type App = ReturnType<typeof createApp>
