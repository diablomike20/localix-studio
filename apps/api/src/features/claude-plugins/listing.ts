import type { Listing, ListingDetail, StoreInstall, StoreJob } from '@localixai/store'

import type { PluginEntry } from './marketplace-file'
import type { SourceRead } from './sources'

/**
 * HOW A CLAUDE CODE PLUGIN LOOKS IN THE STORE: its marketplace entry projected into the Store's
 * contract (`docs/internals/store.md`). Its identity is Claude Code's own, `name@marketplace`.
 * What it contains and whether it runs code are not known until Claude Code installs it, so the
 * Store says neither; its installs are what Claude Code reports.
 */

const SEMVER = /^v?\d+\.\d+\.\d+/

/**
 * Whether the marketplace offers a newer version than the one installed: by semver when both are
 * versions, else (a commit) whenever they differ.
 */
export function offersUpdate(offered: string | undefined, installed: string | undefined): boolean {
  if (!offered || !installed || offered === installed) return false
  if (SEMVER.test(offered) && SEMVER.test(installed))
    return Bun.semver.order(offered.replace(/^v/, ''), installed.replace(/^v/, '')) > 0
  return !SEMVER.test(offered) && !SEMVER.test(installed)
}

/** A plugin as Claude Code names it. */
export const pluginId = (entry: Pick<PluginEntry, 'name'>, marketplace: string) =>
  `${entry.name}@${marketplace}`

/** A source Localix does not vouch for publishes unverified plugins: installing one asks first. */
export const isVerified = (read: SourceRead) => read.source.trust !== 'community'

export function pluginListing(
  entry: PluginEntry,
  read: SourceRead & { marketplace: NonNullable<SourceRead['marketplace']> },
  state: { installs: StoreInstall[]; job?: StoreJob; incompatible?: string },
): Listing {
  const { source, marketplace } = read
  const editorial = source.editorial
  return {
    ref: { kind: 'plugin', id: pluginId(entry, marketplace.name) },
    name: entry.name,
    displayName: entry.displayName ?? entry.name,
    summary: entry.description,
    ...(entry.category ? { category: entry.category } : {}),
    tags: entry.tags,
    publisher: {
      name: entry.author ?? marketplace.owner ?? source.label,
      verified: isVerified(read),
    },
    source: { id: source.id, label: source.label, trust: source.trust, weight: source.weight },
    ...(entry.version ? { version: entry.version } : {}),
    ...(entry.homepage ? { homepage: entry.homepage } : {}),
    ...(entry.origin ? { origin: entry.origin } : {}),
    contents: 'unknown',
    runsCode: 'unknown',
    featured: editorial && entry.curation.featured === true,
    recommended: editorial && entry.curation.installByDefault === true,
    installs: state.installs,
    ...(state.job ? { job: state.job } : {}),
    ...(state.incompatible ? { incompatible: state.incompatible } : {}),
  }
}

/** Its page: the listing, its README when Claude Code keeps a copy, and the facts it states. */
export function pluginDetail(
  listing: Listing,
  entry: PluginEntry,
  marketplace: string,
  readme: string | null,
): ListingDetail {
  const facts = [
    { label: 'Marketplace', value: marketplace },
    ...(entry.version ? [{ label: 'Version', value: entry.version }] : []),
    ...(entry.author ? [{ label: 'Author', value: entry.author }] : []),
    ...(entry.license ? [{ label: 'License', value: entry.license }] : []),
    ...(entry.homepage ? [{ label: 'Homepage', value: entry.homepage }] : []),
  ]
  return { ...listing, readme, media: [], facts, components: [] }
}
