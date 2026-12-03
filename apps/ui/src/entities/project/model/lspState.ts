import { create } from 'zustand'
import type { LspDiagnostic, LspServerState } from '@/shared/api/contracts'

/** One project's language-server state: diagnostics by absolute path, and its servers. */
export interface ProjectLsp {
  readonly diagnostics: Readonly<Record<string, LspDiagnostic[]>>
  readonly servers: readonly LspServerState[]
}

interface LspStateStore {
  readonly byProject: Readonly<Record<string, ProjectLsp>>
}

const EMPTY: ProjectLsp = { diagnostics: {}, servers: [] }

/**
 * The language servers' answers per project, as the workspace stream delivers them
 * (`lsp.diagnostics`, `lsp.status`). The Problems tab, its badge and the editor read it.
 */
export const useLspState = create<LspStateStore>(() => ({ byProject: {} }))

function update(projectId: string, change: (current: ProjectLsp) => ProjectLsp): void {
  useLspState.setState((state) => ({
    byProject: { ...state.byProject, [projectId]: change(state.byProject[projectId] ?? EMPTY) },
  }))
}

/** A file's diagnostics replace what that file had; an empty list clears it. */
export function applyLspDiagnostics(
  projectId: string,
  file: string,
  diagnostics: LspDiagnostic[],
): void {
  update(projectId, (current) => {
    const next = { ...current.diagnostics }
    if (diagnostics.length === 0) delete next[file]
    else next[file] = diagnostics
    return { ...current, diagnostics: next }
  })
}

export function applyLspServers(projectId: string, servers: LspServerState[]): void {
  update(projectId, (current) => ({ ...current, servers }))
}

/** A project's diagnostics by file, or undefined before any arrived. */
export const useProjectDiagnostics = (projectId: string | null | undefined) =>
  useLspState((s) => (projectId ? s.byProject[projectId]?.diagnostics : undefined))

/** A project's language servers, or an empty list. */
export const useProjectLspServers = (projectId: string | null | undefined) =>
  useLspState((s) => (projectId ? s.byProject[projectId]?.servers : undefined)) ?? EMPTY.servers
