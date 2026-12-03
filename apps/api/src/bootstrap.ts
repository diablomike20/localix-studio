/**
 * THE COMPOSITION ROOT: every service the API runs, built once in dependency order.
 *
 * Studio runs no agent of its own. Chats are localixd's: the `localixd` phase starts or finds the
 * daemon and carries the shared Localix Code chat over the realtime socket. Around them Studio
 * keeps the workspace (projects, files, terminals, language servers, previews), the store, the mini
 * apps (whose agent tools reach every chat's harness through Studio's MCP endpoint), secrets and
 * notifications.
 */
import { randomBytes } from 'node:crypto'

import { createApp } from './app'
import { buildSearchService } from './boot/search'
import { createBootShellCommandService } from './boot/shell-command'
import { createInfraPhase, type BootstrapRuntimeInfo } from './bootstrap/infra'
import { createLocalixdPhase } from './bootstrap/localixd'
import { createMiniAppHostsPhase } from './bootstrap/mini-app-hosts'
import { realtimeWebSocket } from './bootstrap/realtime-websocket'
import { createRegistriesPhase } from './bootstrap/registries'
import { createStorePhase, invalidateStoreOn } from './bootstrap/store'
import { miniAppHostsConsumer } from './features/mini-apps/host-changes'
import { startBackgroundJobs } from './bootstrap/background-jobs'
import { envFlag } from './lib/env'
import { startChangeFeedRetention } from './bootstrap/change-feed'
import { createWorkspacePhase } from './bootstrap/workspace'
import { createRelay, projectChangesConsumer } from './features/realtime/relay'
import { startStorePokes } from './features/realtime/store-pokes'
import { createSystemService } from './features/system/service'
import { discardProjectData, sweepOrphanProjectData } from './features/mini-apps/project-storage'
import { localixVersion } from './lib/app-version'
import { createLocalOriginPolicy, parseUiOrigins } from './lib/local-origin-guard'

/** How often the notification journal is cut back to its cap. */
const NOTIFICATIONS_PRUNE_MS = 24 * 60 * 60_000

export async function bootstrap(
  envSource: Record<string, string | undefined> = process.env,
  runtimeInfo?: BootstrapRuntimeInfo,
) {
  const infra = await createInfraPhase(envSource, runtimeInfo)
  const { env, logger, db, notifications, secretsService } = infra
  const registries = createRegistriesPhase(infra)
  const workspace = createWorkspacePhase(infra)
  const localixd = await createLocalixdPhase(infra, workspace)

  // The bearer token of the MCP endpoint: a chat's harness gets it with the endpoint's address,
  // nobody else can learn it, and it dies with the process.
  const mcpToken = randomBytes(32).toString('hex')
  const miniApps = createMiniAppHostsPhase({
    ...infra,
    ...registries,
    deliverWake: localixd.wake,
    mcpToken,
    version: localixVersion() ?? 'dev',
    // The mini apps finished loading: every window re-reads their screens and contributions.
    onSettled: () =>
      workspace.stream.publishToUser(env.LOCALIX_DEFAULT_USER_ID, {
        type: 'resources.changed',
        resources: ['capabilities', 'mini-apps'],
      }),
  })
  const store = createStorePhase({
    miniAppService: miniApps.miniAppService,
    resolveProjectCwd: workspace.resolveProjectCwd,
  })
  const search = buildSearchService({
    projectsService: workspace.projectsService,
    files: workspace.files,
    secretsService,
    storeSearchProvider: store.storeSearchProvider,
  })
  miniApps.backendHost.setSearchRegistry(search.registry)

  // Owners announce on the core change feed; the relay turns each change into a poke at the
  // client surfaces that show it, which re-read their own data.
  const relay = createRelay({
    defaultUserId: env.LOCALIX_DEFAULT_USER_ID,
    // A change that names the Store also leaves its index stale: it syncs again, and the sync's
    // own poke (`startStorePokes`) follows once the fresh listings are written.
    publish: invalidateStoreOn(store.storeService, (userId, resources) =>
      workspace.stream.publishToUser(userId, { type: 'resources.changed', resources }),
    ),
  })
  await infra.changes.core.subscribe('relay', relay.handlers, { kind: 'projector' })
  // A project added, moved or removed changes the folders localixd's chats start in; a removed
  // one takes its notification rows and its mini apps' data with it.
  await infra.changes.core.subscribe(
    'project-followers',
    projectChangesConsumer(async (change) => {
      const { id, userId } = change.ref ?? {}
      if (change.op === 'deleted' && typeof id === 'string' && typeof userId === 'string') {
        notifications.forgetProject(userId, id)
        await discardProjectData([id])
      }
      await localixd.tellWorkspace()
    }),
    { kind: 'projector' },
  )

  // A mini app installed, switched on or off, or a project's change: its backend follows at once.
  await infra.changes.core.subscribe(
    'mini-app-hosts',
    miniAppHostsConsumer(() => miniApps.backendHost.refresh()),
    { kind: 'reactor', reconcile: () => miniApps.backendHost.refresh() },
  )

  const systemService = createSystemService({ db, logger })
  const app = createApp({
    ...(runtimeInfo ? { runtimeInfo } : {}),
    logger,
    defaultUserId: env.LOCALIX_DEFAULT_USER_ID,
    projectsService: workspace.projectsService,
    files: workspace.files,
    userService: workspace.userService,
    notifications,
    mediaStore: infra.mediaStore,
    systemService,
    shellCommandService: createBootShellCommandService({
      cliEntryFromEnv: env.LOCALIX_CLI_ENTRY,
      logger,
    }),
    secretsService,
    searchService: search.service,
    terminalService: workspace.terminalService,
    storeService: store.storeService,
    miniAppService: miniApps.miniAppService,
    miniAppBackendHost: miniApps.routeHost,
    mcp: miniApps.mcpRoutes,
    realtime: {
      workspace: workspace.stream,
      notificationsSubscribe: (...args) => notifications.subscribe(...args),
      chat: localixd.chat,
      lsp: workspace.lspDocumentService,
      wsFrames: registries.wsFrameRegistry,
    },
    ...(env.LOCALIX_UI_DIR ? { uiDir: env.LOCALIX_UI_DIR } : {}),
    // Built once from the boot env: the dev launcher names its Vite origin, a served UI adds the
    // API's own origin, a concrete `HOST` adds its name. An invalid origin stops the boot.
    originPolicy: createLocalOriginPolicy({
      uiOrigins: parseUiOrigins(env.LOCALIX_UI_ORIGINS),
      servesUi: Boolean(env.LOCALIX_UI_DIR),
      bindHost: env.HOST,
    }),
  })

  /** Runs once the server listens: what needs its address, and the timers. */
  const startPostListen = async (signal: AbortSignal, address: { port: number }) => {
    localixd.localixd.mcp([
      {
        type: 'http',
        name: 'localix-studio',
        url: `http://127.0.0.1:${address.port}/mcp`,
        headers: [{ name: 'Authorization', value: `Bearer ${mcpToken}` }],
      },
    ])
    miniApps.start()
    // The backstop behind the deletion above: a folder left by a crash between the two goes now.
    void sweepOrphanProjectData({
      existing: async () => {
        const { projects } = await workspace.projectsService.listProjects(
          env.LOCALIX_DEFAULT_USER_ID,
        )
        return new Set(projects.map((project) => project.id))
      },
    }).catch((error: unknown) =>
      logger.warn({ event: 'mini_apps.project_data_sweep_failed', error: String(error) }),
    )
    startChangeFeedRetention(infra.changes, signal)
    startBackgroundJobs({
      db,
      logger,
      userId: env.LOCALIX_DEFAULT_USER_ID,
      signal,
      nonessentialTraffic: !envFlag('CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC', false),
      miniApps: {
        updateInstalled: () => miniApps.miniAppService.store.updateInstalled(),
        installRecommended: miniApps.miniAppService.installRecommended,
        updateOutdated: miniApps.miniAppService.updateOutdated,
      },
      store: store.storeService,
    })
    const stopStorePokes = startStorePokes({
      store: store.storeService,
      userId: env.LOCALIX_DEFAULT_USER_ID,
      publish: (userId, resources) =>
        workspace.stream.publishToUser(userId, { type: 'resources.changed', resources }),
    })
    signal.addEventListener('abort', stopStorePokes, { once: true })
    const prune = () =>
      void notifications.prune().catch((error: unknown) => {
        logger.warn({ event: 'notifications.prune_failed', error: String(error) })
      })
    const timer = setInterval(prune, NOTIFICATIONS_PRUNE_MS)
    timer.unref?.()
    signal.addEventListener('abort', () => clearInterval(timer), { once: true })
    prune()
  }

  return {
    env,
    logger,
    db,
    app,
    startPostListen,
    // Bun's WebSocket handler for the realtime socket (/rpc/ws): a host that builds its own
    // Bun.serve (the desktop shell) MUST pass it beside `app.fetch`, or the upgrade fails.
    websocket: realtimeWebSocket,
    /** Shutdown, in this order: what writes first, then what it writes to. */
    async shutdown(cleanup: (label: string, run: () => unknown) => Promise<void>) {
      await cleanup('localixd.stop', () => localixd.localixd.stop())
      await cleanup('miniApps.stop', () => miniApps.stop())
      await cleanup('notifications.close', () => notifications.close())
      await cleanup('lspDocumentService.dispose', () => workspace.lspDocumentService.dispose())
      await cleanup('lspManager.dispose', () => workspace.lspManager.dispose())
      await cleanup('terminalService.disposeAll', () => workspace.terminalService.disposeAll())
      await cleanup('fileWatchService.closeAll', () => workspace.fileWatchService.closeAll())
      await cleanup('systemService.stopAll', () => systemService.stopAll())
      for (const subsystem of registries.subsystemRegistry.list())
        await cleanup(`subsystem.${subsystem.id}`, () => subsystem.onShutdown?.())
      await cleanup('changes.close', () => infra.changes.close())
    },
  }
}

export type Bootstrapped = Awaited<ReturnType<typeof bootstrap>>
