import type { Hono } from 'hono'

import { createMiniAppBackendHost } from '../features/mini-apps/backend-host'
import { loadEnabledMiniApps } from '../features/mini-apps/loader'
import { createMiniAppWakes } from '../features/mini-apps/mini-app-wake'
import { resolveMiniAppRouteScope } from '../features/mini-apps/route-scope'
import { createMcpServerRoutes } from '../features/mcp-server/routes'
import { readAvailability } from '../features/capabilities/availability'
import { createCapabilitySourceRepository } from '../features/capabilities/source-repository'
import { createCapabilityRuleRepository } from '../features/capabilities/rule-repository'
import { createMiniAppService } from '../features/mini-apps/service'
import type { MiniAppRouteHost } from '../features/mini-apps/mini-app-route-boot-hold'
import { createMiniAppInstallFacts } from '../features/notifications/producers/mini-app-installs'
import { createProjectsRepository } from '../features/projects/repository'
import {
  createMiniAppConditions,
  observeMiniAppConditions,
  type MiniAppConditions,
} from '../features/notifications/conditions/mini-apps'
import { createFirstReconcileSignal } from '../features/mini-apps/mini-app-route-boot-hold'
import { MINI_APP_WARNINGS, warnOnce } from '../lib/warn-once'
import { localixWorkspaceDir, userHome } from '../lib/env'
import { createMiniAppHostServices } from './mini-app-host-services'
import { createMiniAppMcpToolset, type LoadedScope } from './mini-app-mcp'
import type { InfraPhase } from './infra'
import type { RegistriesPhase } from './registries'

export interface MiniAppHostsPhaseInput
  extends
    Pick<RegistriesPhase, 'subsystemRegistry' | 'capabilityRegistry' | 'wsFrameRegistry'>,
    Pick<
      InfraPhase,
      | 'db'
      | 'env'
      | 'logger'
      | 'notifications'
      | 'changes'
      | 'secretsStore'
      | 'secretExposureShield'
    >,
    Pick<InfraPhase, 'mediaStore'> {
  /** Sends a mini app's wake into the project's open chat; false when Studio has none open. */
  deliverWake: (projectId: string, content: string) => boolean
  /** The bearer token of the MCP server, made per process and handed only to localixd. */
  mcpToken: string
  /** Localix's version, as the MCP server names itself. */
  version: string
  /** After a reconcile settles: publish `resources.changed` so screens re-read their routes. */
  onSettled: () => void
}

export interface MiniAppHostsPhase {
  miniAppService: ReturnType<typeof createMiniAppService>
  backendHost: ReturnType<typeof createMiniAppBackendHost>
  /** The route dispatcher with the first-load signal it holds requests for. */
  routeHost: MiniAppRouteHost
  miniAppConditions: MiniAppConditions
  /** The MCP endpoint serving the loaded mini apps' agent tools to every chat's harness. */
  mcpRoutes: Hono
  /** Loads the mini apps' backends, off the readiness path. */
  start: () => void
  stop: () => Promise<void>
}

export function createMiniAppHostsPhase(input: MiniAppHostsPhaseInput): MiniAppHostsPhase {
  const { db, env, logger } = input
  const userId = env.LOCALIX_DEFAULT_USER_ID
  const warnMiniAppOnce = warnOnce(logger, MINI_APP_WARNINGS)
  const miniAppConditions = createMiniAppConditions(input.notifications, userId)
  observeMiniAppConditions(miniAppConditions)
  const projects = createProjectsRepository(db)
  const workspace = {
    listProjects: async (owner: string) =>
      (await projects.listProjects(owner)).map((project) => ({
        id: project.id,
        name: project.name,
        workingDirectory: project.workingDir,
      })),
    resolveProjectCwd: async (owner: string, projectId: string) =>
      (await projects.getProject(owner, projectId))?.workingDir ?? null,
  }
  const miniAppWakes = createMiniAppWakes({ deliver: input.deliverWake })
  const { hostForMiniApp, releaseMiniApp, settleMiniApp } = createMiniAppHostServices({
    workspace,
    changes: input.changes.miniApps,
    secretsStore: input.secretsStore,
    secretExposureShield: input.secretExposureShield,
    mediaStore: input.mediaStore,
    miniAppWakes,
  })
  // What the last reconcile loaded, per scope: the tools the MCP server serves come from here.
  let scopes: LoadedScope[] = []

  const loadScope = async (projectId: string, cwd: string): Promise<LoadedScope> => ({
    projectId,
    cwd,
    loaded: await loadEnabledMiniApps({
      homeDir: userHome(),
      repo: createCapabilitySourceRepository(db, 'mini-app'),
      availability: await readAvailability(db, { userId }),
      userId,
      projectId,
      cwd,
      logger: {
        warn: (msg, meta) => warnMiniAppOnce({ event: 'mini_app_backend.warn', msg, meta }),
        // `mini_apps.loaded` lands in the runtime log so the start-up budget can report it.
        info: (msg, meta) => logger.info({ ...(meta as object), msg }),
      },
      hostForMiniApp,
    }),
  })

  const backendHost = createMiniAppBackendHost({
    // WHERE a mini app route call happens, resolved per request (`route-scope.ts`).
    resolveScope: ({ userId: owner, request }) =>
      resolveMiniAppRouteScope({
        userId: owner,
        request,
        resolveProjectCwd: workspace.resolveProjectCwd,
        fallbackCwd: localixWorkspaceDir(),
      }),
    loadBackends: async () => {
      // The global scope first, then every project's: each its own `register(ctx)` and folder.
      const global = await loadScope('', localixWorkspaceDir())
      const rest = await Promise.all(
        (await projects.listProjects(userId)).map((project) =>
          loadScope(project.id, project.workingDir),
        ),
      )
      scopes = [global, ...rest]
      const summaries = scopes.flatMap((scope) => scope.loaded.loaded)
      miniAppWakes.recordTools(summaries)
      await miniAppConditions.enabled(new Set(summaries.map((summary) => summary.name)))
      // A global mini app is part of every project's load: wire its one actual scope once.
      const seen = new Set<string>()
      return scopes.flatMap((scope) =>
        scope.loaded.backends.filter((entry) => {
          const key = `${entry.app}\0${entry.projectId}\0${entry.backend.id}`
          if (seen.has(key)) return false
          seen.add(key)
          return true
        }),
      )
    },
    conditions: miniAppConditions,
    releaseHostServices: releaseMiniApp,
    settleHostServices: settleMiniApp,
    subsystemRegistry: input.subsystemRegistry,
    capabilityRegistry: input.capabilityRegistry,
    wsFrameRegistry: input.wsFrameRegistry,
    onSettled: input.onSettled,
    logger: {
      info: (msg) => logger.info({ event: 'mini_app_backend.info', msg }),
      warn: (msg, meta) => warnMiniAppOnce({ event: 'mini_app_backend.warn', msg, meta }),
    },
  })

  const miniAppService = createMiniAppService({
    db,
    capabilityStores: {
      sources: createCapabilitySourceRepository,
      rules: createCapabilityRuleRepository,
    },
    homeDir: userHome(),
    resolveProjectCwd: workspace.resolveProjectCwd,
    invokeUiAction: (...args) => backendHost.invokeUiAction(...args),
    logger: { warn: (msg, meta) => warnMiniAppOnce({ event: 'mini-app.warn', msg, meta }) },
    // A finished install or update is a line in the person's Event Center, said by the store.
    installOutcomes: createMiniAppInstallFacts(input.notifications, userId),
  })

  const firstReconcile = createFirstReconcileSignal()
  const start = (): void => {
    // Off the core readiness path: an unhealthy third-party register() must not stop /health or
    // the UI. A mini app request that arrives first waits (`mini-app-route-boot-hold.ts`).
    void backendHost
      .reconcile()
      .catch((error) => {
        logger.warn({
          event: 'mini_app_backend.boot_failed',
          error: error instanceof Error ? error.message : String(error),
        })
      })
      .finally(firstReconcile.mark)
  }

  const mcpRoutes = createMcpServerRoutes({
    toolset: createMiniAppMcpToolset(() => scopes),
    token: input.mcpToken,
    server: { name: 'localix', version: input.version },
  })

  return {
    miniAppService,
    backendHost,
    routeHost: { middleware: () => backendHost.middleware(), firstReconcile },
    miniAppConditions,
    mcpRoutes,
    start,
    stop: () => backendHost.stop(),
  }
}
