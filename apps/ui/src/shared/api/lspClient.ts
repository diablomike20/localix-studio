import { eventSocket } from './eventSocket'
import type { BufferEdit } from '@localixai/api/lsp-edits'
import type {
  CodeLocation,
  CodeReference,
  LspCodeAction,
  LspColorInfo,
  LspCompletionItem,
  LspDocumentHighlight,
  LspDocumentSymbol,
  LspHoverInfo,
  LspInlayHint,
  LspPosition,
  LspRange,
  LspSignatureHelp,
  RenamePrepare,
  RenameResult,
  WorkspaceSymbol,
} from './contracts'

/**
 * The inspector editor ↔ language-server surface: every `lsp.*` RPC over the shared
 * `/rpc/ws` mux, in one place. Spread into `backendClient`, so callers keep saying
 * `backendClient.lspHover(…)` — this module just owns the LSP half of that object
 * instead of leaving it inlined in the 1200-line client.
 *
 * Document sync (open/change/close) is fire-and-forget: diagnostics for the file ride
 * back on the workspace stream as `lsp.diagnostics` (into `entities/project`'s LSP state).
 */

/** A request whose "nothing to report" answer is an EMPTY LIST, not null. The server
 *  may answer null (no server for the language, request superseded); every list-shaped
 *  LSP call normalizes that to `[]` so no call site repeats the `?? []`. */
async function requestList<T>(payload: Record<string, unknown>): Promise<T[]> {
  return (await eventSocket.request<T[] | null>(payload)) ?? []
}

/** The empty workspace edit — what a rename/code-action that changed nothing returns. */
const NO_EDIT: RenameResult = { changedFiles: [], files: [] }

export const lspApi = {
  async lspOpen(projectId: string, file: string, content: string): Promise<void> {
    await eventSocket.request<{ ok: true }>({ t: 'lsp.open', projectId, file, content })
  },
  async lspChange(projectId: string, file: string, content: string): Promise<void> {
    await eventSocket.request<{ ok: true }>({ t: 'lsp.change', projectId, file, content })
  },
  /** The buffer was written to disk — the language server hears `didSave` (never per keystroke). */
  async lspSave(projectId: string, file: string): Promise<void> {
    await eventSocket.request<{ ok: true }>({ t: 'lsp.save', projectId, file })
  },
  async lspClose(projectId: string, file: string): Promise<void> {
    await eventSocket.request<{ ok: true }>({ t: 'lsp.close', projectId, file })
  },
  async lspHover(
    projectId: string,
    file: string,
    position: LspPosition,
  ): Promise<LspHoverInfo | null> {
    return eventSocket.request<LspHoverInfo | null>({ t: 'lsp.hover', projectId, file, position })
  },
  async lspCompletion(
    projectId: string,
    file: string,
    position: LspPosition,
  ): Promise<LspCompletionItem[]> {
    return requestList<LspCompletionItem>({ t: 'lsp.completion', projectId, file, position })
  },
  async lspDefinition(
    projectId: string,
    file: string,
    position: LspPosition,
  ): Promise<CodeLocation[]> {
    return requestList<CodeLocation>({
      t: 'lsp.definition',
      projectId,
      file,
      position,
    })
  },
  async lspImplementation(
    projectId: string,
    file: string,
    position: LspPosition,
  ): Promise<CodeReference[]> {
    return requestList<CodeReference>({ t: 'lsp.implementation', projectId, file, position })
  },
  async lspTypeDefinition(
    projectId: string,
    file: string,
    position: LspPosition,
  ): Promise<CodeReference[]> {
    return requestList<CodeReference>({ t: 'lsp.typeDefinition', projectId, file, position })
  },
  async lspReferences(
    projectId: string,
    file: string,
    position: LspPosition,
  ): Promise<CodeReference[]> {
    return requestList<CodeReference>({ t: 'lsp.references', projectId, file, position })
  },
  async lspSignatureHelp(
    projectId: string,
    file: string,
    position: LspPosition,
  ): Promise<LspSignatureHelp | null> {
    return eventSocket.request<LspSignatureHelp | null>({
      t: 'lsp.signatureHelp',
      projectId,
      file,
      position,
    })
  },
  async lspDocumentHighlight(
    projectId: string,
    file: string,
    position: LspPosition,
  ): Promise<LspDocumentHighlight[]> {
    return requestList<LspDocumentHighlight>({
      t: 'lsp.documentHighlight',
      projectId,
      file,
      position,
    })
  },
  async lspInlayHint(projectId: string, file: string, range: LspRange): Promise<LspInlayHint[]> {
    return requestList<LspInlayHint>({ t: 'lsp.inlayHint', projectId, file, range })
  },
  async lspDocumentColor(projectId: string, file: string): Promise<LspColorInfo[]> {
    return requestList<LspColorInfo>({ t: 'lsp.documentColor', projectId, file })
  },
  async lspDocumentSymbols(projectId: string, file: string): Promise<LspDocumentSymbol[]> {
    return requestList<LspDocumentSymbol>({ t: 'lsp.documentSymbols', projectId, file })
  },
  async lspWorkspaceSymbols(projectId: string, query: string): Promise<WorkspaceSymbol[]> {
    return requestList<WorkspaceSymbol>({ t: 'lsp.workspaceSymbols', projectId, query })
  },
  async lspPrepareRename(
    projectId: string,
    file: string,
    position: LspPosition,
  ): Promise<RenamePrepare | null> {
    return eventSocket.request<RenamePrepare | null>({
      t: 'lsp.prepareRename',
      projectId,
      file,
      position,
    })
  },
  async lspRename(
    projectId: string,
    file: string,
    position: LspPosition,
    newName: string,
  ): Promise<RenameResult> {
    return (
      (await eventSocket.request<RenameResult | null>({
        t: 'lsp.rename',
        projectId,
        file,
        position,
        newName,
      })) ?? NO_EDIT
    )
  },
  async lspFormatDocument(
    projectId: string,
    file: string,
    options: { tabSize: number; insertSpaces: boolean },
  ): Promise<BufferEdit | null> {
    return eventSocket.request<BufferEdit | null>({
      t: 'lsp.formatDocument',
      projectId,
      file,
      options,
    })
  },
  async lspCodeAction(
    projectId: string,
    file: string,
    range: LspRange,
    kinds?: string[],
    trigger?: 'invoked' | 'automatic',
  ): Promise<LspCodeAction[]> {
    return requestList<LspCodeAction>({
      t: 'lsp.codeAction',
      projectId,
      file,
      range,
      kinds,
      ...(trigger ? { trigger } : {}),
    })
  },
  async lspApplyCodeAction(
    projectId: string,
    file: string,
    action: LspCodeAction,
  ): Promise<RenameResult> {
    return (
      (await eventSocket.request<RenameResult | null>({
        t: 'lsp.applyCodeAction',
        projectId,
        file,
        action,
      })) ?? NO_EDIT
    )
  },
} as const
