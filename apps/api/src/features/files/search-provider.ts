/**
 * FILES search provider: file names and lines in the open project's folder, by ripgrep (the engine
 * the file tree's search uses). It is eager, so "search everything" includes the project's files;
 * with no project open there is no folder and it answers nothing. A search that cannot run
 * throws, and the registry shows "Files could not be searched" rather than an empty group that
 * would read as no matches. A name opens the file; a line opens the file at that line.
 */
import type { SearchHit, SearchProvider } from '@localixai/mini-app-sdk/backend'
import { localixUiUri } from '@localixai/mini-app-sdk/navigation'
import type { FileContentMatch, FileSearchEntry } from './contracts'

/** What the provider reads: the files service's two project searches. */
export interface FilesSearchPort {
  findFiles(
    userId: string,
    projectId: string,
    query: string,
  ): Promise<{ root: string; files: readonly Pick<FileSearchEntry, 'path' | 'name'>[] }>
  searchContent(
    userId: string,
    projectId: string,
    query: string,
  ): Promise<{
    root: string
    matches: readonly Pick<FileContentMatch, 'path' | 'line' | 'lineText'>[]
  }>
}

const FILE_NAME_CAP = 20
const FILE_CONTENT_CAP = 40

const absolute = (root: string, path: string) =>
  root ? `${root.replace(/\/$/, '')}/${path}` : path

export function createFilesSearchProvider(port: FilesSearchPort): SearchProvider {
  return {
    id: 'files',
    title: 'Files',
    tier: 'eager',
    icon: 'file',
    async search(userId, query) {
      const projectId = query.projectId
      if (!projectId) return []
      const [names, content] = await Promise.all([
        port.findFiles(userId, projectId, query.text),
        port.searchContent(userId, projectId, query.text),
      ])
      const hits: SearchHit[] = names.files.slice(0, FILE_NAME_CAP).map((file) => {
        const path = absolute(names.root, file.path)
        return {
          id: `file://${path}`,
          uri: localixUiUri('work-item', ['file'], { path }),
          domain: 'files',
          title: file.name,
          subtitle: file.path,
          icon: 'file',
          score: 0.85,
        }
      })
      for (const match of content.matches.slice(0, FILE_CONTENT_CAP)) {
        const path = absolute(content.root, match.path)
        hits.push({
          id: `file://${path}#L${match.line}`,
          uri: localixUiUri('work-item', ['file'], { path, line: `${match.line}` }),
          domain: 'files',
          title: match.lineText.trim() || match.path,
          subtitle: `${match.path}:${match.line}`,
          snippet: match.lineText,
          icon: 'file',
          score: 0.6,
        })
      }
      return hits
    },
  }
}
