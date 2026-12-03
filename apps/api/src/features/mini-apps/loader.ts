import { createHash } from 'node:crypto'

import type { CapabilitySourceRepository } from '../capabilities/source-repository'
import { scalarConfig } from '../capabilities/source-repository'
import type { AvailabilityReader } from '../capabilities/availability'
import { errorMessage } from '../../lib/errors'
import { freshModuleUrl } from '../../lib/module-url'
import { recordMiniAppLoad } from '../notifications/conditions/mini-apps'
import { buildMiniAppCatalog } from './catalog'
import { resolveMiniAppConfig } from './config'
import { miniAppLoadBlockReason } from './loadable'
import { emptyLoadedMiniApps, type LoadedMiniApps } from './loader-contract'
import type { MiniAppHostServices } from '@localixai/mini-app-sdk/backend'
import { importNativeModule } from './native'
import { makeContext } from './native-context'
import { miniAppProblemReporter } from './problem-reporter'
import {
  agentToolName,
  capMiniAppToolDescription,
  isAcceptableToolName,
  MINI_APP_TOOL_DESCRIPTION_MAX_CHARS,
} from './tool-policy'

export type { LoadedMiniApps } from './loader-contract'

/** The `${KEY}` tokens of a prompt section, filled from the app's settings. */
const fillSettings = (text: string, config: Record<string, unknown>) =>
  text.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, key: string) => {
    const value = config[key]
    if (value === undefined) return ''
    return typeof value === 'string' ? value : JSON.stringify(value)
  })

export interface LoadMiniAppsOptions {
  /** What the scope's rules say; a trust gate decides whatever they do not. */
  availability: AvailabilityReader
  /** The `mini-app` rows of `capability_source`. */
  repo: CapabilitySourceRepository
  userId: string
  projectId: string
  cwd: string
  homeDir: string
  logger?: {
    warn: (msg: string, meta?: unknown) => void
    info?: (msg: string, meta?: unknown) => void
  }
  /** The host services a backend's `register(ctx)` receives, bound to each app. */
  hostForMiniApp?: (app: string) => MiniAppHostServices
}

/**
 * Turn the enabled mini apps of one scope into what the host serves: their backends' agent tools
 * and subsystems, their prompt sections and their guides. `register(ctx)` runs on every load, so a
 * rebuilt backend or changed settings take effect on the next reconcile. A mini app's code is
 * imported only when it may run: a rule allows it, or, where none speaks, it is one Localix ships.
 * A failing app contributes nothing and says why; the others load.
 */
export async function loadEnabledMiniApps(opts: LoadMiniAppsOptions): Promise<LoadedMiniApps> {
  const result = emptyLoadedMiniApps()
  const seenToolNames = new Set<string>()
  const timings: Array<{ name: string; ms: number }> = []
  const startedAt = performance.now()
  const catalog = await buildMiniAppCatalog({
    repo: opts.repo,
    availability: opts.availability,
    userId: opts.userId,
    projectId: opts.projectId,
    cwd: opts.cwd,
    homeDir: opts.homeDir,
  })
  result.awaitingConsent = catalog.awaitingConsent

  for (const { app, state } of catalog.enabled) {
    const summary = {
      name: app.name,
      scope: app.scope,
      description: app.manifest?.description ?? '',
      toolNames: [] as string[],
      error: undefined as string | undefined,
    }
    const finish = () => {
      result.loaded.push(summary)
      recordMiniAppLoad(opts.userId, {
        name: app.name,
        displayName: app.manifest?.displayName,
        projectId: app.scope === 'project' ? app.projectId : '',
        ...(summary.error ? { error: summary.error } : {}),
      })
    }
    const blocked = miniAppLoadBlockReason(app)
    if (blocked || !app.manifest) {
      summary.error = blocked ?? 'The mini app has no readable manifest'
      finish()
      continue
    }

    const config = resolveMiniAppConfig(app.manifest.config, scalarConfig(state?.config))
    const ctx = makeContext(
      app.name,
      app.dir,
      config,
      (message: string) => opts.logger?.warn(`[mini-app:${app.name}] ${message}`),
      opts.cwd,
      opts.userId,
      opts.homeDir,
      opts.hostForMiniApp?.(app.name),
      miniAppProblemReporter(opts.userId),
    )

    // Hashed: the revision is compared and kept, and the settings can hold secrets.
    const settingsRevision = createHash('sha256').update(JSON.stringify(config)).digest('hex')
    const importStartedAt = performance.now()
    for (const entry of app.backendEntries) {
      const revision = `${freshModuleUrl(entry)}#${settingsRevision}`
      try {
        const { tools, backends } = await importNativeModule(entry, ctx)
        for (const backend of backends) {
          result.backends.push({
            app: app.name,
            projectId: app.projectId,
            backend,
            // The path and mtime it was imported under, and the settings it was given: a rebuilt
            // backend, or one whose settings changed, is a new revision the host wires again.
            revision,
          })
        }
        for (const tool of tools) {
          if (!isAcceptableToolName(tool.name)) {
            opts.logger?.warn(`mini app "${app.name}" tool "${tool.name}" rejected (invalid name)`)
            continue
          }
          const agentName = agentToolName(app.name, tool.name)
          if (seenToolNames.has(agentName)) {
            opts.logger?.warn(`mini app "${app.name}" tool "${tool.name}" skipped (name taken)`)
            continue
          }
          seenToolNames.add(agentName)
          const description = capMiniAppToolDescription(tool.description)
          if (description !== tool.description)
            opts.logger?.warn(`mini app "${app.name}" tool "${tool.name}" description capped`, {
              originalChars: tool.description.length,
              maxChars: MINI_APP_TOOL_DESCRIPTION_MAX_CHARS,
            })
          result.tools.push({
            app: app.name,
            tool: description === tool.description ? tool : { ...tool, description },
            ctx,
          })
          summary.toolNames.push(tool.name)
        }
      } catch (error) {
        const message = errorMessage(error)
        summary.error = summary.error ? `${summary.error}; ${message}` : message
        opts.logger?.warn(`mini app "${app.name}" failed to load its backend from ${entry}`, {
          error: message,
        })
      }
    }
    if (app.backendEntries.length > 0)
      timings.push({ name: app.name, ms: Math.round(performance.now() - importStartedAt) })

    for (const section of app.promptSections)
      result.promptSections.push({
        app: app.name,
        title: section.title,
        content: fillSettings(section.content, config),
      })
    for (const command of app.commands) result.commands.push({ app: app.name, ...command })
    if (app.guide) {
      result.guides.push({
        app: app.name,
        file: app.guide,
        ...(app.pages ? { pages: app.pages } : {}),
      })
    }
    finish()
  }

  if (opts.logger?.info && timings.length > 0)
    opts.logger.info('mini apps loaded', {
      event: 'mini_apps.loaded',
      apps: timings.length,
      importMs: timings.reduce((total, entry) => total + entry.ms, 0),
      totalMs: Math.round(performance.now() - startedAt),
      slowest: [...timings].sort((a, b) => b.ms - a.ms).slice(0, 5),
    })
  return result
}
