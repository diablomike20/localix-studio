import type { defineAgentTool } from './agent-tool'
import type { z } from 'zod'

import type { UiNavigationAction } from '../ui/anchors'
import type { MiniAppHelpers } from './helpers'
import type { MiniAppOAuth } from './oauth'
import type { SemanticIndexHost } from './semantic'
import type { MiniAppHostServices } from './host-services'

/**
 * Watch a file or directory on this machine; returns the release.
 *
 * WHY THE HOST OWNS IT. Bun's `node:fs.watch({ recursive: true })` on macOS delivers only part of
 * a burst — a measured 3 of 14 changes, deletes and renames often none — so a mini app that trusts
 * it as its change signal misses updates until a backstop poll. The host's watcher runs on the
 * native backend (FSEvents / inotify / ReadDirectoryChangesW) and reports a dropped-events
 * overflow as an ERROR instead of going quiet. It is a host capability because that backend is a
 * per-platform native addon only the host bundles.
 *
 * `onEvent` gets the changed entry's path RELATIVE to `path` (the file's own name when `path` is a
 * file), or `null` when unknown. `onError` means events may have been lost: re-read once.
 * `recursive: false` reports direct entries only.
 */
export type MiniAppPathWatch = (
  path: string,
  recursive: boolean,
  onEvent: (name: string | null) => void,
  onError: () => void,
) => () => void

/** Resolved mini app config values (declared defaults overlaid with stored values). */
export type MiniAppConfigValues = Record<string, string | number | boolean>

/**
 * Runtime environment facts about the HOST instance, handed to a mini app so it never
 * has to reconstruct the host's address by guessing env vars. The host resolves it
 * from the same single source its system prompt uses, so a mini app and the agent
 * always agree on how to reach this instance.
 */
export interface MiniAppRuntimeInfo {
  /** Loopback-normalized host reachable by callers on the same machine. */
  host: string
  /** The listen port. */
  port: number
  /** Absolute origin, e.g. `http://127.0.0.1:5051`. */
  baseUrl: string
}

export interface MiniAppUiDestination {
  /** Canonical read-only `localix://ui/...` or `localix://resource/...` URI. */
  uri: string
  /** Compact transcript label retained as a manual reopen affordance. */
  label: string
  description?: string
}

/**
 * Host-owned UI intents available to every native mini app tool.
 *
 * A mini app returns the produced object as `AgentToolResult.details`; the frontend
 * resolves the URI through the owning mini app contribution and renders a manual button.
 * A mini app never reveals a view on its own: the host tells the model the offered URI,
 * and the agent decides whether to show it with the core `open` tool.
 */
export interface MiniAppUi {
  offer(destination: MiniAppUiDestination): UiNavigationAction
}

/**
 * A problem a mini app wants a PERSON to see, filed under the mini app.
 *
 * The three slots are the product-wide ones: `message` is one classified sentence
 * ("the webhook endpoint rejected the delivery"), `detail` is the raw thing the HTTP
 * layer / filesystem / CLI actually said, kept for an operator and never rendered on
 * the line itself. `source` names the part of the mini app that produced it, the way a
 * Claude Code hook's notice names the hook event it came from.
 */
export interface MiniAppProblem {
  /** ONE human sentence. Never a status code, never raw engine output. */
  message: string
  /** The raw text behind the sentence. Operators only. */
  detail?: string
  /** What inside the mini app produced this, e.g. `onAssistantMessage`. */
  source?: string
}

/** Context handed to a mini app's native `register(ctx)` / hooks. */
export interface MiniAppContext {
  /** The resolved host user identity for user-scoped mini app state and tools. */
  userId: string
  /** Resolved config (declared defaults overlaid with stored values, incl. secrets). */
  config: MiniAppConfigValues
  /** Absolute mini app directory — read bundled data files relative to this. */
  miniAppDir: string
  miniAppName: string
  /** Log helper, prefixed with the mini app name. */
  log: (message: string) => void
  /**
   * Tell the PERSON something went wrong. `log` tells the server console, which is a
   * different audience: a mini app whose deliveries are all being rejected by a mistyped
   * URL wrote a line nobody would ever read, and the user was never told their
   * notifications had stopped.
   *
   * The host records it in the Event Center as a standing problem, one row per mini app
   * part (`source`) and problem — reporting the same problem again is free, and a
   * different problem from the same `source` replaces the previous row.
   *
   * Present on every load that runs mini app code, so a backend can report a problem from
   * `register`, a route or a tool. Absent only during mini app inspection (Settings reading a
   * mini app's roster), which must not file problems — tolerate its absence.
   *
   * Best-effort and fire-and-forget: it never throws and never blocks the caller.
   *
   * NOT for things the MODEL should act on: a tool that failed says so in its own
   * result. This is for a standing condition a HUMAN has to fix.
   */
  reportProblem?: (problem: MiniAppProblem) => void
  /**
   * The HOST's zod instance. Build tool input schemas with this — a mini app installed
   * to ~/.localix/mini-apps has no node_modules, so `import 'zod'` would fail to
   * resolve AND would be a different module instance than the runtime validates with.
   */
  z: typeof z
  /** The host's tool factory — wrap your tool definitions so required fields are inferred. */
  defineTool: typeof defineAgentTool
  /**
   * The working folder of the scope this load serves: a project's folder, or the workspace folder
   * for the global scope. Use as the cwd for shell/git commands a tool runs. Always a real path.
   */
  cwd: string
  /**
   * Native file watching (see {@link MiniAppPathWatch}). Present on the boot-time backend load;
   * absent on per-run tool/hook loads, so a backend singleton keeps the one it was given.
   */
  watchPath?: MiniAppPathWatch
  /** Shared utilities (config coercion, error results, timeouts, JSON state). */
  helpers: MiniAppHelpers
  /**
   * Provider-neutral UI intents for tool results. Mini apps address their own
   * registered surfaces by canonical URI; the host owns the concrete tab/panel.
   */
  ui: MiniAppUi
  /**
   * Generic OAuth-PKCE utilities for tools that connect third-party accounts
   * (Spotify, Google, …). Persist credentials yourself under `stateDir`.
   */
  oauth: MiniAppOAuth
  /**
   * Writable per-mini-app state directory (`~/.localix/mini-app-state/<app>`) for
   * data that must survive restarts but is not user-facing config (e.g. an account's
   * refresh token). Created on context build.
   */
  stateDir: string
  /**
   * Writable durable data directory (`~/.localix/mini-app-data/<app>`).
   *
   * Unlike `stateDir`, this is inspectable global mini app data shared across projects.
   * For data owned by exactly one project, use {@link projectStorage}.
   */
  dataDir: string
  /**
   * The mini app's folder for ONE project — for anything that belongs to that project (a board, a
   * game, an export) and must go when it does. Kept outside the project's own folder, so nothing
   * of the mini app's lands in the person's repository.
   *
   * Present on EVERY load: the backend's routes and its agent tools alike, with the same folder for
   * the same project. Pass the project the host gave you — `c.env.projectId` in a route,
   * `context.project.id` in a tool's `execute`. The host verifies `userId` owns `projectId` before
   * returning, so a stale or foreign id rejects instead of recreating a deleted project's folder.
   */
  projectStorage?: {
    resolveDataDir(userId: string, projectId: string): Promise<string>
    /**
     * Every project folder this mini app already has, without creating any — for cleanup that
     * spans projects (a label renamed on every board). Absent on hosts that cannot.
     */
    listDataDirs?(): Promise<readonly { projectId: string; dir: string }[]>
  }
  /**
   * The semantic index (see {@link SemanticIndexHost}), the word-match search over this mini app's
   * own collections. Present on every load — the boot-time backend (routes) and each run's tools
   * alike — so a tool's search reads the same index as a route's, and a tool's write is announced
   * to it. Sources are registered by the boot-time
   * load; a source a tool's load registers is ignored. Older hosts give it only as `host.semantic`.
   */
  semantic?: SemanticIndexHost
  /**
   * Host runtime facts (address + inbound-webhook URL). Use this instead of
   * reconstructing the host's address from env — the host is the authority on
   * how it can be reached (it knows the real HOST/PORT and the route path).
   */
  runtime: MiniAppRuntimeInfo
  /**
   * Generic host-service capabilities for a bundled BACKEND subsystem (see
   * {@link MiniAppHostServices}). Present only on the boot-time backend load; a mini app
   * that reads it must tolerate its absence (undefined) on the per-run tool/hook load. What
   * both loads need is on the context itself: {@link projectStorage} and
   * {@link semantic}.
   */
  host?: MiniAppHostServices
}
