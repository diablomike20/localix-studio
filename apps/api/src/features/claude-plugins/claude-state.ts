/**
 * WHAT CLAUDE CODE SAYS IT HAS, read leniently from its `--json` listings (shapes it does not
 * document): the marketplaces it knows (`claude plugin marketplace list --json`) and the plugins
 * it installed (`claude plugin list --json`). An entry that does not read is left out; anything
 * else is not Localix's to judge.
 */

export interface KnownMarketplace {
  name: string
  /** `owner/repo`, for one added from GitHub. */
  repo?: string
  /** A git or https address, or a folder, for one added from there. */
  url?: string
  /** The folder Claude Code keeps it in: its marketplace file is read there. */
  installLocation?: string
}

/** Claude Code's install scopes: `project` is shared in the project, `local` the person's own. */
export type ClaudeScope = 'user' | 'project' | 'local' | 'managed'

export interface InstalledPlugin {
  /** `name@marketplace`. */
  id: string
  version?: string
  scope: ClaudeScope
  enabled: boolean
  /** The project folder a `project` or `local` install belongs to. */
  projectPath?: string
}

type Json = Record<string, unknown>
const records = (value: unknown): Json[] =>
  Array.isArray(value)
    ? value.filter((item): item is Json => typeof item === 'object' && item !== null)
    : []
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value ? value : undefined
const SCOPES: readonly string[] = ['user', 'project', 'local', 'managed']

export function readKnownMarketplaces(json: unknown): KnownMarketplace[] {
  return records(json).flatMap((entry): KnownMarketplace[] => {
    const name = text(entry.name)
    if (!name) return []
    const repo = text(entry.repo)
    const url = text(entry.url) ?? text(entry.path)
    const installLocation = text(entry.installLocation)
    return [
      {
        name,
        ...(repo ? { repo } : {}),
        ...(url ? { url } : {}),
        ...(installLocation ? { installLocation } : {}),
      },
    ]
  })
}

export function readInstalledPlugins(json: unknown): InstalledPlugin[] {
  return records(json).flatMap((entry): InstalledPlugin[] => {
    const id = text(entry.id)
    const scope = text(entry.scope)
    if (!id?.includes('@') || !scope || !SCOPES.includes(scope)) return []
    const version = text(entry.version)
    const projectPath = text(entry.projectPath)
    return [
      {
        id,
        scope: scope as ClaudeScope,
        enabled: entry.enabled === true,
        ...(version ? { version } : {}),
        ...(projectPath ? { projectPath } : {}),
      },
    ]
  })
}
