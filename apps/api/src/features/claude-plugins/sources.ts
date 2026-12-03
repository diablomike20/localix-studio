import { isAbsolute, join } from 'node:path'

import {
  COMMUNITY_SOURCE,
  DEFAULT_SOURCES,
  LOCALIX_MARKETPLACE,
  type Trust,
} from '@localixai/store'

import { errorMessage } from '../../lib/errors'
import type { KnownMarketplace } from './claude-state'
import { MARKETPLACE_FILE, readMarketplaceFile, type MarketplaceFile } from './marketplace-file'

/**
 * THE PLUGIN SOURCES: Localix's default marketplaces (`@localixai/store`'s `DEFAULT_SOURCES`),
 * then every other marketplace the person's Claude Code knows. A default is listed whether Claude
 * Code knows it or not, and is added to Claude Code only when one of its plugins is installed;
 * the rest are Claude Code's own, so adding and removing one is Claude Code's command.
 */

export interface PluginSource {
  /** The default source's id, or Claude Code's name for the marketplace. */
  id: string
  label: string
  /** What `claude plugin marketplace add` takes: `owner/repo`, an address or a folder. */
  input: string
  /** Only these folders are checked out when Claude Code adds it. */
  sparse?: readonly string[]
  trust: Trust
  weight: number
  /** Whether its curation (the `localix` key) reaches Discover. */
  editorial: boolean
  /** Comes with Localix: never removed. */
  builtIn: boolean
  /** Claude Code's record of it, once Claude Code has added it. */
  known?: KnownMarketplace
}

/** One source as read this time: its marketplace, or why it could not be read. */
export interface SourceRead {
  source: PluginSource
  marketplace?: MarketplaceFile
  problem?: string
}

/** How a marketplace file is reached: from disk, or over HTTPS. */
export interface SourceIo {
  readText(path: string): Promise<string>
  fetchText(url: string): Promise<string>
}

const GITHUB_REPO = /^[\w.-]+\/[\w.-]+$/

const aliasesOf = (input: string): readonly string[] =>
  input === LOCALIX_MARKETPLACE.repo ? [input, ...LOCALIX_MARKETPLACE.formerRepos] : [input]

export function pluginSources(known: readonly KnownMarketplace[]): PluginSource[] {
  const claimed = new Set<string>()
  const defaults = DEFAULT_SOURCES.filter((entry) => entry.kind === 'plugin').map((entry) => {
    const aliases = aliasesOf(entry.input).map((alias) => alias.toLowerCase())
    const match = known.find(
      (it) =>
        !claimed.has(it.name) &&
        (it.name === entry.id ||
          (it.repo !== undefined && aliases.includes(it.repo.toLowerCase()))),
    )
    if (match) claimed.add(match.name)
    return {
      id: entry.id,
      label: entry.label ?? entry.id,
      input: entry.input,
      ...(entry.paths ? { sparse: entry.paths } : {}),
      trust: entry.trust,
      weight: entry.weight,
      editorial: entry.editorial,
      builtIn: true,
      ...(match ? { known: match } : {}),
    }
  })
  const own = known
    .filter((it) => !claimed.has(it.name))
    .map((it): PluginSource => ({
      id: it.name,
      label: it.name,
      input: it.repo ?? it.url ?? it.name,
      ...COMMUNITY_SOURCE,
      builtIn: false,
      known: it,
    }))
  return [...defaults, ...own]
}

/** The GitHub repository a source lives in, when it does. */
const repoOf = (source: PluginSource) =>
  source.known?.repo ?? (GITHUB_REPO.test(source.input) ? source.input : undefined)

/** The marketplace file at `input` before Claude Code has it: a repository, an address, a folder. */
export async function readMarketplaceAt(input: string, io: SourceIo): Promise<string> {
  if (GITHUB_REPO.test(input))
    return io.fetchText(`https://raw.githubusercontent.com/${input}/HEAD/${MARKETPLACE_FILE}`)
  if (/^https:\/\/\S+\.json$/i.test(input)) return io.fetchText(input)
  if (isAbsolute(input)) return io.readText(join(input, MARKETPLACE_FILE))
  throw new Error('It can be read once Claude Code has added it')
}

/** Reads one source: in Claude Code's own copy when it has one, else where it lives. */
export async function readSource(source: PluginSource, io: SourceIo): Promise<SourceRead> {
  try {
    const location = source.known?.installLocation
    const raw = location
      ? await io.readText(join(location, MARKETPLACE_FILE))
      : await readMarketplaceAt(source.input, io)
    return { source, marketplace: readMarketplaceFile(raw, repoOf(source)) }
  } catch (error) {
    const gone = (error as NodeJS.ErrnoException).code === 'ENOENT'
    return {
      source,
      problem: gone ? `Its folder holds no ${MARKETPLACE_FILE}` : errorMessage(error),
    }
  }
}
