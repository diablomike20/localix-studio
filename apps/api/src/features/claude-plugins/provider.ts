import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import type {
  InstallableProvider,
  Scope,
  StoreActor,
  StoreInstall,
  StoreProvider,
} from '@localixai/store'

import { ConflictError, InvalidRequestError, NotFoundError } from '../../lib/domain-errors'
import { createCatalog, type Found } from './catalog'
import { CLAUDE_MISSING, type RunClaude } from './cli'
import { createAct, missingError } from './commands'
import type { ClaudeScope, InstalledPlugin } from './claude-state'
import { createJobs } from './jobs'
import { isVerified, offersUpdate, pluginDetail, pluginId, pluginListing } from './listing'
import { createSourceActions } from './source-actions'
import type { SourceIo } from './sources'

export interface ClaudePluginProviderDeps {
  run: RunClaude
  /** The person's home folder: where their own (`user`) installs are asked and made. */
  home: string
  /** A project's folder: a `project` install is Claude Code's, run there. */
  resolveProjectCwd: (userId: string, projectId: string) => Promise<string | null>
  readText?: SourceIo['readText']
  fetchText?: SourceIo['fetchText']
}

export type ClaudePluginProvider = InstallableProvider &
  Required<
    Pick<
      StoreProvider,
      | 'setEnabled'
      | 'projectInstalls'
      | 'previewSource'
      | 'addSource'
      | 'removeSource'
      | 'refreshSource'
    >
  > & {
    /** Resolves once every queued install and update has ended. */
    settled(): Promise<void>
  }

/** How long reading a marketplace file over the network may take. */
const FETCH_MS = 20_000

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS) })
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return response.text()
}

/** The scopes of the plugin's installs that belong to `cwd`'s project. */
const inProject = (plugin: InstalledPlugin, cwd: string) =>
  (plugin.scope === 'project' || plugin.scope === 'local') && plugin.projectPath === cwd

/**
 * CLAUDE CODE PLUGINS AS A STORE PROVIDER (`docs/internals/store.md`): the marketplaces' plugins,
 * installed, updated, switched and removed by Claude Code's own commands, for the person (`user`,
 * run in their home folder) or for one project (Claude Code's `project` scope, run in its folder).
 * Localix keeps no plugin of its own: what is installed is what Claude Code says. Without Claude
 * Code the plugins are still listed, each saying it cannot be installed.
 */
export function createClaudePluginStoreProvider(
  deps: ClaudePluginProviderDeps,
): ClaudePluginProvider {
  const listeners = new Set<() => void>()
  const changed = () => {
    for (const listener of listeners) listener()
  }
  const io: SourceIo = {
    readText: deps.readText ?? ((path) => readFile(path, 'utf8')),
    fetchText: deps.fetchText ?? fetchText,
  }
  const catalog = createCatalog({ run: deps.run, home: deps.home, io })
  const jobs = createJobs(changed)
  const act = createAct(deps.run)
  const sourceActions = createSourceActions({
    catalog,
    io,
    act,
    run: deps.run,
    home: deps.home,
    moved: () => {
      catalog.reset()
      changed()
    },
  })

  async function projectCwd(actor: StoreActor): Promise<string> {
    if (!actor.projectId)
      throw new InvalidRequestError('plugin_project_required', 'A project install needs a project')
    const cwd = await deps.resolveProjectCwd(actor.userId, actor.projectId)
    if (!cwd) throw new NotFoundError('project_not_found', 'That project has no folder here')
    return cwd
  }
  const cwdFor = (scope: Scope, actor: StoreActor) =>
    scope === 'project' ? projectCwd(actor) : Promise.resolve(deps.home)

  /** Claude Code's scope for the install `scope` names: a project's may be its `local` one. */
  async function claudeScope(id: string, scope: Scope, cwd: string): Promise<ClaudeScope> {
    if (scope === 'user') return 'user'
    const { plugins } = await catalog.installed(cwd)
    return plugins.find((plugin) => plugin.id === id && inProject(plugin, cwd))?.scope ?? 'project'
  }

  const installOf =
    (scope: Scope, offered: string | undefined) =>
    (plugin: InstalledPlugin): StoreInstall => ({
      scope,
      ...(plugin.version ? { version: plugin.version } : {}),
      enabled: plugin.enabled,
      ...(offersUpdate(offered, plugin.version) ? { updateTo: offered } : {}),
    })

  async function usable(id: string): Promise<Found> {
    const found = await catalog.find(id)
    if (found.catalog.missing) throw missingError()
    return found
  }

  async function listings() {
    const [read, installed] = await Promise.all([catalog.get(), catalog.installed(deps.home)])
    const missing = read.missing || installed.missing
    const listings = read.reads.flatMap((source) => {
      const marketplace = source.marketplace
      if (!marketplace) return []
      return marketplace.plugins.map((entry) => {
        const id = pluginId(entry, marketplace.name)
        const job = jobs.of(id)
        const installs = installed.plugins
          .filter((plugin) => plugin.id === id && plugin.scope === 'user')
          .map(installOf('user', entry.version))
        return pluginListing(
          entry,
          { ...source, marketplace },
          {
            installs,
            ...(job ? { job } : {}),
            ...(missing ? { incompatible: CLAUDE_MISSING } : {}),
          },
        )
      })
    })
    const problems = [
      ...(missing ? [CLAUDE_MISSING] : []),
      ...read.problems,
      ...sourceActions.problems(),
      ...(installed.problem ? [installed.problem] : []),
      ...read.reads.flatMap((it) => (it.problem ? [`${it.source.label}: ${it.problem}`] : [])),
    ]
    return { listings, problems }
  }

  async function projectInstalls(actor: StoreActor & { projectId: string }) {
    const cwd = await projectCwd(actor)
    const [read, installed] = await Promise.all([catalog.get(), catalog.installed(cwd)])
    const offered = new Map(
      read.reads.flatMap((source) =>
        (source.marketplace?.plugins ?? []).map(
          (entry) => [pluginId(entry, source.marketplace!.name), entry.version] as const,
        ),
      ),
    )
    const byId = new Map<string, StoreInstall[]>()
    for (const plugin of installed.plugins.filter((it) => inProject(it, cwd)))
      byId.set(plugin.id, [
        ...(byId.get(plugin.id) ?? []),
        installOf('project', offered.get(plugin.id))(plugin),
      ])
    return [...byId].map(([id, installs]) => ({ id, installs }))
  }

  return {
    kind: 'plugin',

    listings,

    async detail(id, actor) {
      const { entry, read } = await catalog.find(id)
      const listing = (await listings()).listings.find((it) => it.ref.id === id)!
      const own = actor.projectId
        ? await projectInstalls({ ...actor, projectId: actor.projectId })
        : []
      const project = own.find((it) => it.id === id)?.installs ?? []
      const location = read.source.known?.installLocation
      const readme =
        location && entry.folder
          ? await io.readText(join(location, entry.folder, 'README.md')).catch(() => null)
          : null
      return pluginDetail(
        { ...listing, installs: [...listing.installs, ...project] },
        entry,
        read.marketplace.name,
        readme,
      )
    },

    async plan(id, scope, actor) {
      const { read } = await usable(id)
      if (scope === 'project') await projectCwd(actor)
      const verified = isVerified(read)
      const listing = (await listings()).listings.find((it) => it.ref.id === id)!
      return {
        scope,
        adds: [],
        runs: [],
        network: [],
        requires: [],
        warnings: [
          ...(verified ? [] : [`${listing.publisher.name} is not a publisher Localix verifies`]),
          ...(read.source.known
            ? []
            : [`Adds the ${read.marketplace.name} marketplace to Claude Code first`]),
          ...(scope === 'project'
            ? ["Kept in the project's Claude Code settings, for everyone who opens it"]
            : []),
        ],
        needsConsent: !verified,
      }
    },

    async install(id, scope, consent, actor) {
      const { read } = await usable(id)
      if (!isVerified(read) && !consent.plan)
        throw new ConflictError(
          'plugin_unverified',
          'Localix does not verify its publisher: confirm',
        )
      const cwd = await cwdFor(scope, actor)
      jobs.start(id, 'install', async () => {
        // Read again when it runs: a job queued before it may have added the marketplace.
        const { source } = (await catalog.find(id)).read
        if (!source.known) {
          const sparse = source.sparse?.length ? ['--sparse', ...source.sparse] : []
          await act(['plugin', 'marketplace', 'add', source.input, ...sparse, '--json'], deps.home)
          catalog.reset()
        }
        await act(['plugin', 'install', id, '--scope', scope, '--json'], cwd)
      })
    },

    async update(id, scope, actor) {
      await usable(id)
      const cwd = await cwdFor(scope, actor)
      const as = await claudeScope(id, scope, cwd)
      jobs.start(id, 'update', () => act(['plugin', 'update', id, '--scope', as, '--json'], cwd))
    },

    async remove(id, scope, actor) {
      const cwd = await cwdFor(scope, actor)
      const as = await claudeScope(id, scope, cwd)
      await jobs.now(id, () => act(['plugin', 'uninstall', id, '--scope', as, '--json'], cwd))
    },

    async setEnabled(id, scope, enabled, actor) {
      const cwd = await cwdFor(scope, actor)
      const as = await claudeScope(id, scope, cwd)
      const verb = enabled ? 'enable' : 'disable'
      await jobs.now(id, () => act(['plugin', verb, id, '--scope', as, '--json'], cwd))
    },

    projectInstalls,

    ...sourceActions.methods,

    subscribe(onChange) {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },

    settled: () => jobs.settled(),
  }
}
