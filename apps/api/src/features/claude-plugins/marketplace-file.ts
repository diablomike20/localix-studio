import { gitOrigin, npmOrigin, readCuration, type Curation } from '@localixai/store'

/**
 * A CLAUDE CODE MARKETPLACE'S FILE (`.claude-plugin/marketplace.json`), read leniently: what a
 * listing needs of each plugin entry, and every entry that does not read dropped alone. A plugin
 * installed by running a command is left out: installing it would run that command, and Localix
 * never accepts one for the person. So is one its marketplace marks not available.
 */

export const MARKETPLACE_FILE = '.claude-plugin/marketplace.json'

export interface PluginEntry {
  name: string
  description: string
  displayName?: string
  version?: string
  author?: string
  category?: string
  tags: string[]
  homepage?: string
  license?: string
  /** Its folder inside the marketplace's own repository, when it is kept there. */
  folder?: string
  /** Where it comes from, normalized (`@localixai/store` identity). */
  origin?: string
  /** The marketplace keeper's picks under the `localix` key, a field Claude Code ignores. */
  curation: Curation
}

export interface MarketplaceFile {
  name: string
  owner?: string
  plugins: PluginEntry[]
}

type Json = Record<string, unknown>

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined
const words = (value: unknown): string[] =>
  Array.isArray(value) ? value.flatMap((word) => text(word) ?? []) : []

/** A person named as an object with a name, or as the name alone. */
const personOf = (value: unknown) => text(value) ?? (isRecord(value) ? text(value.name) : undefined)

/** A relative folder, without `./` and slashes around it; none for one that leaves the repository. */
function folderOf(path: string | undefined): string | undefined {
  const folder = path?.replace(/^\.\//, '').replace(/^\/+|\/+$/g, '')
  return folder && !folder.split('/').includes('..') ? folder : undefined
}

function sourceOf(raw: unknown, repo: string | undefined) {
  if (typeof raw === 'string') {
    const folder = folderOf(raw)
    return { folder, origin: repo ? gitOrigin({ url: repo, path: folder ?? '' }) : undefined }
  }
  if (!isRecord(raw)) return { folder: undefined, origin: undefined }
  const kind = text(raw.source)
  const at = { path: text(raw.path), ref: text(raw.ref) }
  const url = kind === 'github' ? text(raw.repo) : text(raw.url)
  const origin =
    kind === 'npm' && text(raw.package)
      ? npmOrigin(text(raw.package)!)
      : url
        ? gitOrigin({
            url,
            ...(at.path ? { path: at.path } : {}),
            ...(at.ref ? { ref: at.ref } : {}),
          })
        : undefined
  return { folder: kind === 'local' ? folderOf(at.path) : undefined, origin }
}

function entryOf(raw: unknown, repo: string | undefined): PluginEntry | null {
  if (!isRecord(raw)) return null
  const name = text(raw.name)
  const source = raw.source
  if (!name || (isRecord(source) && source.source === 'command')) return null
  if (isRecord(raw.policy) && raw.policy.installation === 'NOT_AVAILABLE') return null
  const { folder, origin } = sourceOf(source, repo)
  const sha = isRecord(source) ? text(source.sha) : undefined
  const version = text(raw.version) ?? sha?.slice(0, 12)
  const optional = {
    displayName: text(raw.displayName),
    version,
    author: personOf(raw.author),
    category: text(raw.category),
    homepage: text(raw.homepage),
    license: text(raw.license),
    folder,
    origin,
  }
  return {
    name,
    description: text(raw.description) ?? '',
    tags: [...new Set([...words(raw.keywords), ...words(raw.tags)])],
    curation: readCuration(raw.localix),
    ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== undefined)),
  }
}

/**
 * The file's marketplace and plugins. `repo` is the GitHub repository it lives in, when it does:
 * a plugin kept in a folder of it comes from that repository. Throws when the text is not a
 * marketplace at all, so its source says why.
 */
export function readMarketplaceFile(raw: string, repo?: string): MarketplaceFile {
  let file: unknown
  try {
    file = JSON.parse(raw)
  } catch (error) {
    throw new Error(`Its marketplace file is not JSON: ${(error as Error).message}`)
  }
  const name = isRecord(file) ? text(file.name) : undefined
  if (!isRecord(file) || !name) throw new Error('Its marketplace file names no marketplace')
  const plugins = Array.isArray(file.plugins) ? file.plugins : []
  const owner = personOf(file.owner)
  return {
    name,
    ...(owner ? { owner } : {}),
    plugins: plugins.flatMap((entry) => entryOf(entry, repo) ?? []),
  }
}
