/**
 * The intents Studio's host answers itself (`HOST_HANDLED` of the runtime), the rest going to the
 * core. A message's chips are read as it goes (`resolveDraft`); the `@` list is localixd's search
 * of the chat's folder; written paths are linked against the disk; what only Studio's window can
 * do (open a file or a diff, a terminal, the clipboard, a file picker, a chat in a panel of its
 * own) goes to the page that asked as a Studio command. Nothing a page waits on goes unanswered.
 */
import { stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'

import type {
  CoreIntent,
  HostMessage,
  LinkHit,
  Suggestion,
  ViewId,
} from '@localix-ai/code-contracts'
import type { ContextReaders, HostIntents, Log } from '@localix-ai/code-runtime'
import { logFailure, parseLink, promptChain, resolveDraft } from '@localix-ai/code-runtime'

import type { StudioCommand } from './bridge'
import { INSTALL_COMMAND } from './daemon/install'

/** A path localixd found in a folder, from its root. */
export interface FoundFile {
  readonly path: string
  readonly kind: 'file' | 'dir'
}

export interface StudioIntentDeps {
  /** A core message for one page, after its `ready`. */
  readonly post: (view: ViewId, message: HostMessage) => void
  /** A Studio command for one page. */
  readonly command: (view: ViewId, command: StudioCommand) => void
  /** The page came up: the hub marks it ready and the core posts it a snapshot. */
  readonly ready: (view: ViewId) => void
  readonly toCore: (view: ViewId, intent: CoreIntent) => void
  /** Try the daemon again. */
  readonly retry: () => void
  /** Install localixd with its official installer, then start it. */
  readonly install: () => void
  /** localixd's search of `root` for `query`. */
  readonly search: (root: string, query: string) => Promise<readonly FoundFile[]>
  /** The folder new chats start in, for the `@` list before a chat has one. */
  readonly folder: () => string | null
  readonly readers: ContextReaders
  readonly log: Log
}

const name = (path: string) => path.split('/').findLast(Boolean) ?? path
const parent = (path: string) => path.split('/').slice(0, -1).join('/')

function fileRow(root: string, found: FoundFile): Suggestion {
  const path = isAbsolute(found.path) ? found.path : join(root, found.path)
  const folder = found.kind === 'dir'
  return {
    ref: folder ? { kind: 'folder', path } : { kind: 'file', path, lines: null },
    label: name(found.path),
    detail: parent(found.path),
    group: folder ? 'folders' : 'files',
    scope: null,
    icon: folder ? 'folder' : 'file',
  }
}

async function isFolder(path: string): Promise<boolean | null> {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    // Not there: the written path is not a link.
    return null
  }
}

async function linkHits(base: string | null, candidates: readonly string[]): Promise<LinkHit[]> {
  return Promise.all(
    candidates.map(async (text) => {
      const link = parseLink(text)
      if (link === null) return { text, path: null, lines: null, folder: false }
      const path = isAbsolute(link.path) || base === null ? link.path : join(base, link.path)
      const folder = await isFolder(path)
      return folder === null
        ? { text, path: null, lines: null, folder: false }
        : { text, path, lines: link.lines, folder }
    }),
  )
}

export function studioIntents(deps: StudioIntentDeps): HostIntents {
  const { log, post, command } = deps
  const chain = promptChain({
    resolve: (parts) => resolveDraft(parts, deps.readers),
    toCore: deps.toCore,
    log,
  })
  return {
    ready: (view) => deps.ready(view),
    mentions: (view, intent) => {
      const root = deps.folder()
      const rows =
        root === null || intent.text === ''
          ? Promise.resolve([])
          : deps.search(root, intent.text).then((found) => found.map((f) => fileRow(root, f)))
      void rows
        .then((results) =>
          post(view, {
            type: 'mentions',
            query: intent.query,
            results,
            crumbs: [],
            partial: false,
          }),
        )
        .catch(logFailure(log, 'listing what to attach'))
    },
    links: (view, intent) =>
      void linkHits(intent.base, intent.candidates)
        .then((hits) => post(view, { type: 'links', base: intent.base, hits }))
        .catch(logFailure(log, 'linking written paths')),
    attach: (view) => command(view, { kind: 'attach' }),
    // Studio's page drops files as paths (`insert`), never as bytes.
    'attach.file': () => log.warn('a page sent a dropped file as bytes; Studio takes paths'),
    'context.pick': (view) => command(view, { kind: 'attach' }),
    prompt: (view, intent) => chain.prompt(view, intent),
    'session.new': (view, intent) => chain.sessionNew(view, intent),
    'file.open': (view, { path, lines, side }) =>
      command(view, { kind: 'file.open', path, lines, side }),
    'file.reveal': (view, { path }) => command(view, { kind: 'file.reveal', path }),
    'ref.show': (view, { ref }) => command(view, { kind: 'ref.show', ref }),
    'image.open': (view, { mime, data, name: label }) =>
      command(view, { kind: 'image.open', mime, data, name: label }),
    'text.show': (view, { title, text }) => command(view, { kind: 'text.show', title, text }),
    'code.insert': (view, { text }) => command(view, { kind: 'code.insert', text }),
    'code.file': (view, { text, language }) => command(view, { kind: 'code.file', text, language }),
    'code.terminal': (view, { text }) => command(view, { kind: 'code.terminal', text }),
    copy: (view, { text }) => command(view, { kind: 'copy', text }),
    'session.pop': (view, intent) =>
      command(view, { kind: 'open-chat', route: { kind: 'session', session: intent.id } }),
    'chat.pop': (view) => command(view, { kind: 'open-chat', route: { kind: 'home' } }),
    // Studio has no native picker: the page's own menus choose, so a pick is answered empty.
    pick: (view, intent) => post(view, { type: 'picked', request: intent.request, value: null }),
    // The missing screen's actions: Studio installs localixd itself, or types its installer into a
    // terminal for the person to watch.
    daemon: (view, intent) => {
      if (intent.action === 'retry') deps.retry()
      else if (intent.action === 'install') deps.install()
      else if (intent.action === 'install-terminal')
        command(view, { kind: 'code.terminal', text: INSTALL_COMMAND })
      else log.info(`daemon action ${intent.action} is not offered in Studio`)
    },
    'model.favorite': () => undefined,
    'problems.fix': () => undefined,
    'changes.review': (view) => {
      const folder = deps.folder()
      if (folder === null) return
      post(view, {
        type: 'insert',
        parts: [
          { kind: 'ref', ref: { kind: 'changes', folder, scope: 'working' } },
          { kind: 'text', text: ' Review these changes.' },
        ],
      })
      post(view, { type: 'focus' })
    },
  }
}
