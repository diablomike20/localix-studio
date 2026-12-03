// Maps the shared inspector open-request channel (InspectorRequest) onto editor-grid
// effects, so existing callers (`inspector.openFile(...)`, agent reveals, the file
// tree, mini app work items, …) drive the grid unchanged once it replaces the inspector docks.
import type { InspectorRequest } from '@/shared/lib/inspectorBus'
import { baseName } from '@localixai/mini-app-sdk/ui/utilities'
import { tabIdInScope, type WorkItem } from '@/entities/workspace-grid/model'

/** Which projects a prefix close reaches (see `workItemIdMatchesPrefix`). */
export interface CloseTarget {
  project?: string
  everyProject?: boolean
  /** The candidate tab's own scope — what `everyProject` strips, never a guess from the id. */
  itemScope?: string
}

export type GridBusEffect =
  | { type: 'open'; item: WorkItem; ephemeral?: boolean; replace?: boolean; activate?: boolean }
  | { type: 'close'; id: string }
  | { type: 'close-prefix'; prefix: string; project?: string; everyProject?: boolean }
  | { type: 'close-scope'; scope: string }

/**
 * Match an exact work item or one of its colon-delimited children. A caller may pass a
 * prefix already ending in `:` for a raw family. This prevents removing
 * `db-console:abc2` together with `db-console:abc`.
 */
export function workItemIdMatchesPrefix(
  id: string,
  prefix: string,
  target: CloseTarget = {},
): boolean {
  // A project's tab is `<id>@<project>` (`tabIdInScope`), so a bare prefix never reached it.
  // Which projects a close reaches is the caller's to say: `project` closes that project's tabs
  // only (the same card in another project is a different tab); `everyProject` closes them in
  // every project — for a thing that is app-wide, like a removed database connection — and reads
  // the suffix from the tab's OWN scope rather than parsing the id; with neither, ids are taken
  // exactly as they are.
  let bare = id
  if (target.project !== undefined) {
    const suffix = `@${target.project}`
    if (!id.endsWith(suffix)) return false
    bare = id.slice(0, -suffix.length)
  } else if (target.everyProject && target.itemScope && id.endsWith(`@${target.itemScope}`)) {
    bare = id.slice(0, -`@${target.itemScope}`.length)
  }
  return prefix.endsWith(':')
    ? bare.startsWith(prefix)
    : bare === prefix || bare.startsWith(`${prefix}:`)
}

/** Translate one InspectorRequest into the grid effect(s) to run. Every session-bound request
 *  names its chat, and its tab is keyed + scoped by THAT chat: the same path opened in two chats
 *  is two independent tabs. The focused chat is never consulted — it used to fill in for a
 *  request that named none, which put one chat's file in another chat's workspace. */
export function inspectorRequestToEffects(req: InspectorRequest): GridBusEffect[] {
  const sessionKey = (prefix: string, projectId: string, path: string) =>
    `${prefix}:${projectId}:${path}`
  switch (req.kind) {
    case 'media-file':
      // A stored (dropped/uploaded) file opens by media content id — no on-disk path — keyed
      // by its id within the chat it was opened in, and titled by the original filename.
      return [
        {
          type: 'open',
          item: {
            kind: 'file',
            id: sessionKey('file:media', req.projectId, req.mediaId),
            title: req.name,
            scope: req.projectId,
            payload: { path: '', mediaId: req.mediaId, name: req.name, revealAt: Date.now() },
          },
        },
      ]
    case 'file':
      return [
        {
          type: 'open',
          ephemeral: req.ephemeral,
          replace: req.replace,
          item: {
            kind: 'file',
            id: sessionKey('file', req.projectId, req.path),
            title: baseName(req.path),
            scope: req.projectId,
            payload: {
              path: req.path,
              line: req.line,
              column: req.column,
              endLine: req.endLine,
              endColumn: req.endColumn,
              // Carried on the payload so re-rendering the tab keeps the choice the OPEN asked
              // for; it is one request's intent, not a stored preference for the file type.
              openWith: req.openWith,
              revealAt: Date.now(),
            },
          },
        },
      ]
    case 'diff':
      return [
        {
          type: 'open',
          ephemeral: req.ephemeral,
          item: {
            kind: 'diff',
            id: sessionKey('diff', req.projectId, req.path),
            title: req.title ?? baseName(req.path),
            scope: req.projectId,
            payload: {
              path: req.path,
              diff: req.diff,
              deleted: req.deleted,
              provenance: req.provenance,
              multiFile: req.multiFile,
              rootPath: req.rootPath,
              truncated: req.truncated,
              languagePath: req.languagePath,
              conflict: req.conflict,
              staging: req.staging,
            },
          },
        },
      ]
    // One Browser tab per chat (`tabIdInScope` qualifies the singleton id by its chat).
    case 'preview':
      return [
        {
          type: 'open',
          item: { kind: 'preview', id: 'preview', title: 'Browser', scope: req.projectId },
        },
      ]
    case 'close-preview':
      return [{ type: 'close', id: tabIdInScope('preview', 'preview', req.projectId) }]
    case 'close-project':
      // Free the deleted project's ENTIRE scope — every file/diff/terminal/preview/… tab and its
      // chats — in one shot.
      return [{ type: 'close-scope', scope: req.projectId }]
    case 'terminal':
      // Terminals aren't a pure open: creating one needs an async backend PTY, and
      // reveal-or-create depends on what's already open. useGridInspectorBus handles
      // this kind directly via the terminalTabs helper, so no grid effect here.
      return []
    case 'settings':
      return [{ type: 'open', item: { kind: 'settings', id: 'settings', title: 'Settings' } }]
    case 'focus-work-item':
      // Handled directly by useGridInspectorBus because it must inspect the live
      // grid and must never synthesize a payload-less replacement WorkItem.
      return []
    case 'work-item':
      // A subsystem-contributed tab. The
      // feature already computed the WorkItemKind, stable id, title, scope and payload —
      // core just opens it, so this mapping names no subsystem.
      return [
        {
          type: 'open',
          ephemeral: req.ephemeral,
          replace: req.replace,
          ...(req.activate === false ? { activate: false } : {}),
          item: {
            kind: req.workKind,
            id: req.id,
            title: req.title,
            ...(req.scope ? { scope: req.scope } : {}),
            payload: req.payload,
          },
        },
      ]
    case 'close-work-items':
      // Close a group of subsystem tabs by id prefix (the subsystem owns the grammar —
      // e.g. all of one removed db connection's `db-console:<id>[:…]` tabs).
      return [
        {
          type: 'close-prefix',
          prefix: req.prefix,
          ...(req.project !== undefined ? { project: req.project } : {}),
          ...(req.everyProject ? { everyProject: true } : {}),
        },
      ]
    case 'global-search':
      // The chat's Search tab (fixed id → one per chat); seed query in payload.
      return [
        {
          type: 'open',
          item: {
            kind: 'global-search',
            id: 'global-search',
            title: 'Search',
            scope: req.projectId,
            payload: { query: req.query ?? null, scope: req.scope ?? null },
          },
        },
      ]
  }
}
