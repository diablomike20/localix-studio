import type { LspDiagnostic } from '../lsp/lsp-client'
import type { LspServerState } from '../lsp/lsp-manager-types'
import type { TerminalServiceDeps } from '../terminal/service-deps'
import type { RealtimeResource } from './resources'

type Published<K extends 'publishLifecycle' | 'publishState'> = Parameters<
  NonNullable<TerminalServiceDeps[K]>
>[2]

/**
 * Everything the workspace stream carries to a window, as `w\n<projectId>\n<json>` frames (an
 * empty project id addresses the whole user). One union, so a window narrows on `type` and the
 * server cannot publish a shape the window does not know.
 */
export type WorkspaceEvent =
  /** Owners changed these resources: a surface showing one re-reads it. */
  | { type: 'resources.changed'; resources: RealtimeResource[] }
  /** Files changed under a watched project; `paths: []` means reload everything visible. */
  | {
      type: 'fs.changed'
      projectId: string
      paths: string[]
      changedPaths?: string[]
      live?: boolean
    }
  | { type: 'lsp.diagnostics'; projectId: string; file: string; diagnostics: LspDiagnostic[] }
  | { type: 'lsp.status'; projectId: string; servers: LspServerState[] }
  | (Published<'publishLifecycle'> & { projectId: string })
  | (Published<'publishState'> & { projectId: string })
