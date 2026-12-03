import { mkdirSync } from 'node:fs'
import { z } from 'zod'
import { isUiNavigationAction } from '@localixai/mini-app-sdk/ui'
import {
  defineAgentTool,
  type MiniAppContext,
  type MiniAppHostServices,
  type MiniAppUi,
  type MiniAppUiDestination,
} from '@localixai/mini-app-sdk/backend'
import { resolveRuntimeAddress } from '../../lib/runtime-address'
import { makeMiniAppOAuth } from './oauth'
import { miniAppDataDir, miniAppStateDir } from './paths'
import type { MiniAppConfigValues } from './config'
import { makeHelpers } from './native-helpers'
import type { MiniAppProblemReporter } from './problem-reporter'

function invalidMiniAppUiDestination(destination: MiniAppUiDestination): never {
  throw new Error(
    `Invalid mini app UI destination "${destination.uri}". Expected a canonical read-only localix://ui/... or localix://resource/... URI with a short label.`,
  )
}

export function makeMiniAppUi(): MiniAppUi {
  return {
    offer(destination) {
      const action = { type: 'ui.navigate' as const, ...destination }
      return isUiNavigationAction(action) ? action : invalidMiniAppUiDestination(destination)
    },
  }
}

/** Build the context object passed to a mini app's `register()`. `host` is the generic
 *  backend host-service seam; inspection passes none. */
export function makeContext(
  miniAppName: string,
  miniAppDir: string,
  config: MiniAppConfigValues,
  log: (message: string) => void,
  cwd: string,
  userId: string,
  /** The home the mini app's state and data roots live in — the one discovery was given. */
  home: string,
  host?: MiniAppHostServices,
  reportProblem?: MiniAppProblemReporter,
): MiniAppContext {
  const stateDir = miniAppStateDir(miniAppName, home)
  const dataDir = miniAppDataDir(miniAppName, home)
  try {
    mkdirSync(stateDir, { recursive: true })
    mkdirSync(dataDir, { recursive: true })
  } catch {
    // unwritable home — the mini app will surface the error if it actually needs state
  }
  const address = resolveRuntimeAddress()
  return {
    userId,
    config,
    miniAppDir,
    miniAppName,
    log,
    // Bound to the mini app name here, so a mini app can only ever speak as itself. The
    // SESSION is not bound: one context serves every chat, so the caller passes its own.
    ...(reportProblem ? { reportProblem: (problem) => reportProblem(miniAppName, problem) } : {}),
    z,
    defineTool: defineAgentTool,
    cwd,
    ...(host?.watchPath ? { watchPath: host.watchPath } : {}),
    helpers: makeHelpers(),
    ui: makeMiniAppUi(),
    oauth: makeMiniAppOAuth(miniAppName),
    stateDir,
    dataDir,
    // A tool and a route read the same host services, so they never disagree about a chat's
    // folder or the index it searches.
    ...(host?.projectStorage ? { projectStorage: host.projectStorage } : {}),
    ...(host?.semantic ? { semantic: host.semantic } : {}),
    runtime: address,
    host,
  }
}
