import type { LspManager } from './lsp-manager-types'
import type { LspDocumentService } from './service-contract'

interface QueryPorts {
  getManager: () => LspManager
  /** The project root for a file-scoped request, behind the buffer's own pending sync. */
  projectRootAfterSync: (userId: string, projectId: string, file: string) => Promise<string>
}

/** The file-scoped editor requests that forward one query to the manager, unchanged. */
export function createServiceQueries({
  getManager,
  projectRootAfterSync,
}: QueryPorts): Pick<
  LspDocumentService,
  | 'hover'
  | 'completion'
  | 'signatureHelp'
  | 'inlayHint'
  | 'documentColor'
  | 'documentSymbols'
  | 'documentHighlight'
  | 'prepareRename'
  | 'codeAction'
> {
  return {
    async hover(userId, projectId, file, position) {
      const projectRoot = await projectRootAfterSync(userId, projectId, file)
      return getManager().hover(projectRoot, file, position)
    },

    async completion(userId, projectId, file, position) {
      const projectRoot = await projectRootAfterSync(userId, projectId, file)
      return getManager().completion(projectRoot, file, position)
    },

    async signatureHelp(userId, projectId, file, position) {
      const projectRoot = await projectRootAfterSync(userId, projectId, file)
      return getManager().signatureHelp(projectRoot, file, position)
    },

    async inlayHint(userId, projectId, file, range) {
      const projectRoot = await projectRootAfterSync(userId, projectId, file)
      return getManager().inlayHint(projectRoot, file, range)
    },

    async documentColor(userId, projectId, file) {
      const projectRoot = await projectRootAfterSync(userId, projectId, file)
      return getManager().documentColor(projectRoot, file)
    },

    async documentSymbols(userId, projectId, file) {
      const projectRoot = await projectRootAfterSync(userId, projectId, file)
      return getManager().documentSymbols(projectRoot, file)
    },

    async documentHighlight(userId, projectId, file, position) {
      const projectRoot = await projectRootAfterSync(userId, projectId, file)
      return getManager().documentHighlight(projectRoot, file, position)
    },

    async prepareRename(userId, projectId, file, position) {
      const projectRoot = await projectRootAfterSync(userId, projectId, file)
      return getManager().prepareRename(projectRoot, file, position)
    },

    async codeAction(userId, projectId, file, range, kinds, trigger) {
      const projectRoot = await projectRootAfterSync(userId, projectId, file)
      return getManager().codeAction(projectRoot, file, range, kinds, trigger)
    },
  }
}
