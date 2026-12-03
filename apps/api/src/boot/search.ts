/**
 * Composes the global search: each provider is a domain the search box groups by, registered in
 * the order its group appears (that order is the contract). Mini apps add theirs live through the
 * backend host, which is handed the registry. Chats are localixd's and searched in the chat
 * itself, so there is no chat or message provider here.
 */
import { createSearchProviderRegistry, type SearchProvider } from '@localixai/mini-app-sdk/backend'

import { createProjectsSearchProvider } from '../features/projects/search-provider'
import type { createProjectsService } from '../features/projects/service'
import { createFilesSearchProvider, type FilesSearchPort } from '../features/files/search-provider'
import { createSecretsSearchProvider } from '../features/secrets/search-provider'
import type { createSecretsService } from '../features/secrets/service'
import { createSearchService } from '../features/search/service'

export interface SearchCompositionDeps {
  projectsService: Pick<ReturnType<typeof createProjectsService>, 'listProjects'>
  secretsService: Pick<ReturnType<typeof createSecretsService>, 'list'>
  /** The open project's file names and lines. */
  files: FilesSearchPort
  /** The Store's packages not yet installed: its group comes after everything installed. */
  storeSearchProvider?: SearchProvider
}

export function buildSearchService(deps: SearchCompositionDeps) {
  const registry = createSearchProviderRegistry()
  registry.register(
    createProjectsSearchProvider({
      listProjects: async (userId) =>
        (await deps.projectsService.listProjects(userId)).projects.map((p) => ({
          id: p.id,
          name: p.name,
          workingDir: p.workingDir,
        })),
    }),
  )
  registry.register(createFilesSearchProvider(deps.files))
  registry.register(
    createSecretsSearchProvider({
      listItems: async (userId) =>
        (await deps.secretsService.list(userId)).map((item) => ({
          key: item.key,
          label: item.label,
          type: item.type,
        })),
    }),
  )
  if (deps.storeSearchProvider) registry.register(deps.storeSearchProvider)
  return { registry, service: createSearchService({ registry }) }
}
