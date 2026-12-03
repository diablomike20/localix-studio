import type { AgentTool, MiniAppContext } from '@localixai/mini-app-sdk/backend'

import type { BackendSubsystem } from '../ext/subsystem-contrib'

/**
 * WHAT A MINI APP LOAD PRODUCES — the shape every consumer of `loadEnabledMiniApps` reads. Only
 * what mini apps contribute: a plugin's skills, MCP servers or hooks are never here
 * (docs/internals/plugins-and-mini-apps.md).
 */

/** One agent tool, with the app that registered it and the context its `register(ctx)` had. */
export interface LoadedMiniAppTool {
  app: string
  tool: AgentTool
  ctx: MiniAppContext
}

export interface LoadedMiniApps {
  /** The agent tools enabled mini apps' backends register, served through the MCP server. */
  tools: LoadedMiniAppTool[]
  /** Declarative instruction sections (size-capped by schema), sent as the MCP instructions. */
  promptSections: Array<{ app: string; title: string; content: string }>
  /** Each enabled mini app's commands, served as the MCP server's prompts. */
  commands: Array<{ app: string; name: string; description: string; prompt: string }>
  /** Each enabled mini app's guide, read on demand through the MCP server's guide tool. */
  guides: Array<{ app: string; file: string; pages?: string }>
  /**
   * Process-global backend subsystems, collected for the backend host (`backend-host.ts`), which
   * wires them at boot and on every enable and disable. `revision` is the import identity of the
   * code it came from, so a rebuilt backend is re-wired.
   */
  backends: Array<{ app: string; projectId: string; backend: BackendSubsystem; revision: string }>
  /** One line per enabled mini app, for diagnostics and the wake's tool check. */
  loaded: Array<{
    name: string
    scope: 'global' | 'project'
    description: string
    toolNames: string[]
    error?: string
  }>
  /** Installed, waiting on a decision, deliberately not loaded. */
  awaitingConsent: string[]
}

/** A load with nothing in it: what a load starts from, and what a failed load degrades to. */
export function emptyLoadedMiniApps(): LoadedMiniApps {
  return {
    tools: [],
    promptSections: [],
    commands: [],
    guides: [],
    backends: [],
    loaded: [],
    awaitingConsent: [],
  }
}
