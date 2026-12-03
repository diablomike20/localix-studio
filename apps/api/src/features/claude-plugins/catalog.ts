import { NotFoundError } from '../../lib/domain-errors'
import { COMMAND_NOT_FOUND, jsonOf, outcomeOf, type RunClaude } from './cli'
import { readInstalledPlugins, readKnownMarketplaces, type InstalledPlugin } from './claude-state'
import { pluginId } from './listing'
import type { MarketplaceFile, PluginEntry } from './marketplace-file'
import { pluginSources, readSource, type SourceIo, type SourceRead } from './sources'

/**
 * WHAT CLAUDE CODE OFFERS AND HAS: the sources read once and kept until a refresh or a source
 * write says they moved (no timer reads them again), and the installs asked of Claude Code on
 * each read, since a person also installs from Claude Code itself.
 */

export interface Catalog {
  reads: SourceRead[]
  /** No `claude` to run: what is listed cannot be installed. */
  missing: boolean
  /** What Claude Code could not tell this time, in a sentence each. */
  problems: string[]
}

/** One plugin entry with the source it was read from. */
export interface Found {
  entry: PluginEntry
  read: SourceRead & { marketplace: MarketplaceFile }
  catalog: Catalog
}

/** The plugins Claude Code has installed, as it lists them from one folder. */
export interface Installed {
  plugins: InstalledPlugin[]
  missing: boolean
  problem?: string
}

export function createCatalog(deps: { run: RunClaude; home: string; io: SourceIo }) {
  let loading: Promise<Catalog> | null = null

  async function load(): Promise<Catalog> {
    const answer = await deps.run(['plugin', 'marketplace', 'list', '--json'], { cwd: deps.home })
    const missing = answer.code === COMMAND_NOT_FOUND
    const said = outcomeOf(answer)
    const problems =
      !missing && !said.ok ? [`Claude Code could not list its marketplaces: ${said.message}`] : []
    const known = readKnownMarketplaces(jsonOf(answer))
    const reads = await Promise.all(
      pluginSources(known).map((source) => readSource(source, deps.io)),
    )
    return { reads, missing, problems }
  }

  const get = (): Promise<Catalog> => {
    loading ??= load().catch((error: unknown) => {
      loading = null
      throw error
    })
    return loading
  }

  return {
    get,
    /** The sources moved: the next read reads them again. */
    reset: () => void (loading = null),

    /** The entry Claude Code calls `id`, or the Store's not-found. */
    async find(id: string): Promise<Found> {
      const catalog = await get()
      for (const read of catalog.reads) {
        const marketplace = read.marketplace
        const entry = marketplace?.plugins.find((it) => pluginId(it, marketplace.name) === id)
        if (marketplace && entry) return { entry, read: { ...read, marketplace }, catalog }
      }
      throw new NotFoundError('plugin_not_found', `No marketplace offers ${id}`)
    },

    /** What Claude Code reports installed, asked from `cwd` (a project's installs are its own). */
    async installed(cwd: string): Promise<Installed> {
      const answer = await deps.run(['plugin', 'list', '--json'], { cwd })
      if (answer.code === COMMAND_NOT_FOUND) return { plugins: [], missing: true }
      const said = outcomeOf(answer)
      if (!said.ok)
        return {
          plugins: [],
          missing: false,
          problem: `Claude Code could not list its plugins: ${said.message}`,
        }
      return { plugins: readInstalledPlugins(jsonOf(answer)), missing: false }
    },
  }
}

export type PluginCatalog = ReturnType<typeof createCatalog>
