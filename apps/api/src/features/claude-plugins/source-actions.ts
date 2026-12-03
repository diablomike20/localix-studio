import type { SourcePreview, SourceView } from '@localixai/store'

import { InvalidRequestError, NotFoundError } from '../../lib/domain-errors'
import type { PluginCatalog } from './catalog'
import { outcomeOf, type RunClaude } from './cli'
import type { Act } from './commands'
import { isVerified } from './listing'
import { readMarketplaceFile } from './marketplace-file'
import { readMarketplaceAt, type SourceIo } from './sources'

/**
 * THE PLUGIN SOURCES' ACTIONS: reading them again, adding, previewing and removing one. A source
 * the person adds or removes is a marketplace of Claude Code's, changed by its own command;
 * Localix's defaults stay. Every write reads the sources again (`moved`).
 */
export function createSourceActions(deps: {
  catalog: PluginCatalog
  io: SourceIo
  act: Act
  run: RunClaude
  home: string
  /** The sources moved: read them again, and tell the Store. */
  moved: () => void
}) {
  /** Why Claude Code could not update its marketplaces the last time it was asked. */
  let updateProblem: string | null = null

  return {
    /** What the last refresh could not do, for the listings' problems. */
    problems: (): string[] => (updateProblem ? [updateProblem] : []),

    /** The provider's source methods (`StoreProvider`). */
    methods: {
      async refresh(): Promise<void> {
        // Claude Code reads its own marketplaces again; Localix's defaults it does not have are
        // fetched again on the next read.
        const said = outcomeOf(
          await deps.run(['plugin', 'marketplace', 'update'], { cwd: deps.home }),
        )
        updateProblem =
          said.ok || said.missing
            ? null
            : `Claude Code could not update its marketplaces: ${said.message}`
        deps.moved()
      },

      async sources(): Promise<SourceView[]> {
        return (await deps.catalog.get()).reads.map(({ source, marketplace, problem }) => ({
          kind: 'plugin' as const,
          id: source.id,
          label: source.label,
          url: source.input,
          builtIn: source.builtIn,
          count: marketplace?.plugins.length ?? 0,
          trust: source.trust,
          ...(source.builtIn ? { defaultSource: true } : {}),
          ...(problem ? { problem } : {}),
        }))
      },

      async refreshSource(id: string): Promise<void> {
        const read = (await deps.catalog.get()).reads.find((it) => it.source.id === id)
        if (!read) throw new NotFoundError('plugin_source_not_found', `No plugin source ${id}`)
        if (read.source.known)
          await deps.act(
            ['plugin', 'marketplace', 'update', read.source.known.name, '--json'],
            deps.home,
          )
        deps.moved()
      },

      async previewSource(input: string): Promise<SourcePreview> {
        const address = input.trim()
        const file = readMarketplaceFile(await readMarketplaceAt(address, deps.io))
        const { reads } = await deps.catalog.get()
        const same = reads.find(
          (it) =>
            it.source.input.toLowerCase() === address.toLowerCase() ||
            it.marketplace?.name === file.name,
        )
        const publishers = [file.owner, ...file.plugins.map((entry) => entry.author)]
        return {
          kind: 'plugin',
          id: address,
          label: file.name,
          publishers: [...new Set(publishers.flatMap((name) => name ?? []))],
          count: file.plugins.length,
          icons: [],
          verified: same ? isVerified(same) : false,
          added: same?.source.known !== undefined,
        }
      },

      async addSource(input: string): Promise<void> {
        await deps.act(['plugin', 'marketplace', 'add', input.trim(), '--json'], deps.home)
        deps.moved()
      },

      async removeSource(id: string): Promise<void> {
        const read = (await deps.catalog.get()).reads.find((it) => it.source.id === id)
        if (!read) throw new NotFoundError('plugin_source_not_found', `No plugin source ${id}`)
        if (read.source.builtIn)
          throw new InvalidRequestError(
            'plugin_source_built_in',
            'A marketplace that comes with Localix stays in the Store',
          )
        await deps.act(
          ['plugin', 'marketplace', 'remove', read.source.known!.name, '--json'],
          deps.home,
        )
        deps.moved()
      },
    },
  }
}
