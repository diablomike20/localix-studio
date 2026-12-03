/**
 * Studio's host of Localix Code's chat core: every adapter wired to it, as Localix Code for VS Code
 * wires its extension host. Events from the daemon's process, the pages and Studio's projects go
 * through one loop into `step`; its effects come back through the effect table to the adapter that
 * owns each. The pages are Studio's chat panels, reached over the realtime socket.
 */
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'

import type { CoreState, HostEvent } from '@localix-ai/code-core'
import { init, step } from '@localix-ai/code-core'
import type { HostMessage, ViewId } from '@localix-ai/code-contracts'
import type { McpServer } from '@localix-ai/localixd-sdk'
import { decodeIntent, promptKey, sessionId, viewId } from '@localix-ai/code-contracts'
import type { Log } from '@localix-ai/code-runtime'
import {
  createLoop,
  DaemonLink,
  describeError,
  effectHandlers,
  intentHandlers,
  routeIntent,
  runEffect,
} from '@localix-ai/code-runtime'

import type { ChatPage, StudioCommand } from './bridge'
import { createInstaller, runInstaller } from './daemon/install'
import { DaemonProcess } from './daemon/process'
import { locateDaemon } from './daemon/locate'
import { DueTimer } from './due-timer'
import { studioIntents, type FoundFile } from './intents'
import { persistedWriter, readPersisted } from './persisted'
import { scopedToFolder, workspaceOf } from './project-scope'
import { contextReaders } from './readers'
import { wakeTarget } from './wake-target'
import { writeIfUnchanged } from './write-file'
import { ViewHub } from './view-hub'

export interface LocalixdHostDeps {
  readonly log: Log
  /** Where the core keeps its routes and open sessions between runs. */
  readonly stateFile: string
  /** An explicit `localixd` path; empty to search the login `PATH`. */
  readonly daemonPath: string
  /** Studio's version, as the daemon is told it. */
  readonly version: string
}

/** The view Studio's own messages come from (a mini app's wake): no page draws it. */
const STUDIO_VIEW = viewId('studio') as ViewId

const SETTINGS = {
  enterSends: true,
  showThoughts: false,
  implicitContext: false,
  favoriteModels: [],
  recentModels: [],
} as const

const isFound = (value: unknown): value is FoundFile =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as FoundFile).path === 'string' &&
  ((value as FoundFile).kind === 'file' || (value as FoundFile).kind === 'dir')

export async function createLocalixdHost(deps: LocalixdHostDeps) {
  const { log } = deps
  const queue: { feed: (event: HostEvent) => void } = { feed: () => undefined }
  const feed = (event: HostEvent): void => queue.feed(event)
  const hub = new ViewHub()
  const pages = new Map<ViewId, ChatPage>()
  const command = (view: ViewId | null, studio: StudioCommand): void => {
    for (const [id, page] of pages) if (view === null || view === id) page.command(studio)
  }
  let folders: readonly string[] = []
  const link = new DaemonLink({
    feed,
    log,
    client: { name: 'localix-studio', version: deps.version },
  })
  const installer = createInstaller({
    run: runInstaller,
    setup: (step) => hub.postFromCore(null, { type: 'setup', step }),
    start: () => daemon.start(),
    showMissing: (searched) => feed({ kind: 'missing', searched }),
    log,
  })
  const daemon = new DaemonProcess({
    locate: () => locateDaemon(deps.daemonPath),
    // A daemon that is not there is installed first; the missing screen is for a failed install.
    emit: (event) =>
      event.kind === 'missing' ? void installer.missing(event.searched) : feed(event),
    connect: (transport) => link.open(transport),
    log,
  })
  const timer = new DueTimer(() => feed({ kind: 'due' }))
  const handlers = effectHandlers({
    feed,
    daemon,
    link,
    post: (view, message) => hub.postFromCore(view, message),
    timer: (at) => timer.set(at),
    diff: async (path, title, before, after) =>
      command(null, { kind: 'diff', path, title, before, after }),
    changes: async (title, files) => command(null, { kind: 'changes', title, files }),
    read: (path) => readFile(path, 'utf8'),
    write: writeIfUnchanged,
    notify: (level, text, session) => command(null, { kind: 'notify', level, text, session }),
    status: (status) => command(null, { kind: 'status', status }),
    persist: persistedWriter(deps.stateFile, (text) => log.warn(text)),
    log,
  })
  const loop = createLoop<CoreState>({
    step,
    run: (effect) => runEffect(handlers, effect),
    clock: Date.now,
    onError: (effect, error) => log.error(`carrying out ${effect.kind}: ${describeError(error)}`),
  })
  queue.feed = (event) => loop.feed(event)
  const search = async (root: string, query: string): Promise<readonly FoundFile[]> => {
    const found = await link.request('_ai.localix/files/search', { root, query, limit: 30 })
    const matches = (found as { readonly matches?: unknown }).matches
    return Array.isArray(matches) ? matches.filter(isFound) : []
  }
  const intents = intentHandlers(
    studioIntents({
      post: (view, message) => hub.postFromHost(view, message),
      command,
      ready: (view) => {
        hub.markReady(view, () => feed({ kind: 'view.opened', view, route: null }))
        const step = installer.step()
        if (step !== null) hub.postFromHost(view, { type: 'setup', step })
      },
      install: () => void installer.install(),
      toCore: (view, intent) => feed({ kind: 'intent', view, intent }),
      retry: () => feed({ kind: 'retry' }),
      search,
      folder: () => folders[0] ?? null,
      readers: contextReaders(log),
      log,
    }),
    (view, intent) => feed({ kind: 'intent', view, intent }),
  )
  loop.start(init(await readPersisted(deps.stateFile), Date.now()))
  feed({ kind: 'settings', settings: SETTINGS })

  return {
    /**
     * A chat page connected: it gets the core's messages after its `ready`. `folder` is the
     * project its window shows, read at each post (a project's folder can move): the page is
     * offered that folder alone (`project-scope.ts`); null shows it every project's.
     */
    attach(view: string, page: ChatPage, folder: () => string | null = () => null): void {
      const id = viewId(view)
      if (id === null) return log.warn(`a page named itself ${view}, which is no view id`)
      pages.set(id, page)
      hub.add(id, {
        post: (message: HostMessage) => {
          const home = folder()
          page.post(home === null ? message : scopedToFolder(message, home))
        },
      })
    },
    /** A page's message: an intent of Localix Code's contract. */
    page: (view: string, message: unknown): void => {
      const id = viewId(view)
      const intent = decodeIntent(message)
      if (id === null || intent === null) log.warn('a page sent a message that is not an intent')
      else routeIntent(intents, id, intent)
    },
    /** A page went away; `returns`: it comes back with the same view (its window reconnects). */
    closed: (view: string, returns: boolean): void => {
      const id = viewId(view)
      if (id === null) return
      pages.delete(id)
      hub.remove(id)
      feed({ kind: 'view.closed', view: id, returns })
    },
    /** Studio's projects changed: the folders new chats start in. */
    workspace(next: readonly string[]): void {
      folders = next
      feed({ kind: 'workspace', workspace: workspaceOf(next) })
    },
    /**
     * A message into a chat open in Studio, sent as the person's would be: now, or queued behind
     * the turn in flight. False when no chat of that id is open here.
     */
    prompt(session: string, text: string): boolean {
      const id = sessionId(session)
      if (id === null || loop.state()?.view.open[id] === undefined) return false
      const key = promptKey(`studio-${randomUUID()}`)
      if (key === null) return false
      feed({
        kind: 'intent',
        view: STUDIO_VIEW,
        intent: { type: 'prompt', session: id, key, parts: [{ kind: 'text', text }] },
      })
      return true
    },
    /**
     * A mini app's wake into the chat open in `folder` (`wake-target.ts`), sent as {@link prompt}
     * sends. False when no chat is open there: a wake never opens one.
     */
    wake(folder: string, text: string): boolean {
      const state = loop.state()
      const target = state
        ? wakeTarget({ open: state.view.open, routes: state.routes }, folder)
        : null
      return target !== null && this.prompt(target, text)
    },
    /**
     * The MCP servers every chat opened from now on gets (the mini apps' tools); a chat already
     * open keeps the ones it was opened with.
     */
    mcp(servers: readonly McpServer[]): void {
      feed({ kind: 'mcp', servers })
    },
    /** A chat's folder and title, from the daemon's list or the chat open here; null if unknown. */
    session(session: string): { readonly cwd: string; readonly title: string } | null {
      const view = loop.state()?.view
      const id = sessionId(session)
      if (!view || id === null) return null
      const known = view.open[id] ?? view.sessions.find((row) => row.id === id)
      return known ? { cwd: known.cwd, title: known.title } : null
    },
    async stop(): Promise<void> {
      timer.clear()
      await daemon.stop()
    },
  }
}
