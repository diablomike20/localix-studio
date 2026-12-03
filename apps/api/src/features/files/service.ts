import type { FileOpsContext } from './service/file-ops'
import * as fileOps from './service/file-ops'
import { openProjectEnv } from './service/file-ops-context'
import type { createFileWatchService } from '../fs-watch/service'

/**
 * A project's files as the editor, the explorer and search see them. Every method delegates to
 * `service/file-ops` with the same context; the exception that carries a decision is that every
 * listing and every file read arms the live tree watcher.
 */
export interface ProjectFilesDeps {
  fileOpsCtx: FileOpsContext
  fileWatchService: ReturnType<typeof createFileWatchService>
}

export function createProjectFilesService({ fileOpsCtx, fileWatchService }: ProjectFilesDeps) {
  return {
    /**
     * The folder a process STARTS in for this project (a terminal, a language server), refused
     * with 409 `workspace_folder_*` when it is not there.
     */
    async resolveProjectDir(userId: string, projectId: string): Promise<string> {
      return (await openProjectEnv(fileOpsCtx, userId, projectId)).dir
    },

    async readFile(
      userId: string,
      projectId: string,
      filePath: string,
      opts?: { full?: boolean; knownHash?: string; signal?: AbortSignal },
    ) {
      // A read arms the watcher too. An editor can be open on a file whose tree was never
      // listed (a restored tab, a link from the transcript, a server restart while the file
      // stayed open), and with only listings arming, no watcher existed to send it `fs.changed`
      // — a terminal edit or a branch switch left the buffer silently stale. Not awaited: the
      // read's answer does not depend on it, and arming an already-live root is a recency bump.
      void fileWatchService.arm(userId, projectId).catch(() => false)
      return fileOps.readFile(fileOpsCtx, userId, projectId, filePath, opts)
    },

    async writeFile(
      userId: string,
      projectId: string,
      filePath: string,
      content: string,
      baseHash: string,
    ) {
      return fileOps.writeFile(fileOpsCtx, userId, projectId, filePath, content, baseHash)
    },

    async listDirectory(userId: string, projectId: string, dirPath?: string) {
      // EVERY listing (re-)arms the live tree watcher, not just the root one: a watcher lost to
      // a server restart, eviction or a backend failure must come back on the client's next
      // read — a reconnect's re-list, a watch-driven refresh, a folder expand — rather than on a
      // Refresh button. Arming an already-live root only bumps its recency. Its answer rides the
      // listing, so the tree learns it is no longer live from the very re-list a watcher failure
      // asks it for.
      const [listing, live] = await Promise.all([
        fileOps.listDirectory(fileOpsCtx, userId, projectId, dirPath),
        fileWatchService.arm(userId, projectId),
      ])
      return { ...listing, live }
    },

    async createFileEntry(
      userId: string,
      projectId: string,
      parentPath: string,
      name: string,
      kind: 'file' | 'dir',
    ) {
      return fileOps.createEntry(fileOpsCtx, userId, projectId, parentPath, name, kind)
    },

    async renameFileEntry(userId: string, projectId: string, targetPath: string, newName: string) {
      return fileOps.renameEntry(fileOpsCtx, userId, projectId, targetPath, newName)
    },

    async pasteFileEntry(
      userId: string,
      projectId: string,
      source: string,
      destDir: string,
      mode: 'move' | 'copy',
    ) {
      return fileOps.pasteEntry(fileOpsCtx, userId, projectId, source, destDir, mode)
    },

    async deleteFileEntry(
      userId: string,
      projectId: string,
      targetPath: string,
      opts?: { permanent?: boolean },
    ) {
      return fileOps.deleteEntry(fileOpsCtx, userId, projectId, targetPath, opts)
    },

    async duplicateFileEntry(userId: string, projectId: string, targetPath: string) {
      return fileOps.duplicateEntry(fileOpsCtx, userId, projectId, targetPath)
    },

    async undoFileOp(userId: string, projectId: string) {
      return fileOps.undoLastFileOp(fileOpsCtx, userId, projectId)
    },

    async revealFileEntry(userId: string, projectId: string, targetPath: string) {
      return fileOps.revealEntry(fileOpsCtx, userId, projectId, targetPath)
    },

    async findFiles(
      userId: string,
      projectId: string,
      query: string,
      opts?: fileOps.FindFilesOptions,
    ) {
      return fileOps.findFiles(fileOpsCtx, userId, projectId, query, opts)
    },

    async searchContent(
      userId: string,
      projectId: string,
      query: string,
      opts?: fileOps.ContentSearchOptions,
    ) {
      return fileOps.searchContent(fileOpsCtx, userId, projectId, query, opts)
    },

    async replaceContent(
      userId: string,
      projectId: string,
      query: string,
      replacement: string,
      opts?: fileOps.ContentSearchOptions,
    ) {
      return fileOps.replaceContent(fileOpsCtx, userId, projectId, query, replacement, opts)
    },
  }
}

export type ProjectFilesService = ReturnType<typeof createProjectFilesService>
