import { describe, expect, test } from 'bun:test'
import type { Listing } from '@localixai/store'

import { CLAUDE_MISSING } from './cli'
import { offersUpdate } from './listing'
import { createClaudePluginStoreProvider } from './provider'
import { fakeClaude, type FakeInstall, type FakeMarketplace } from './testing'

const HOME = '/home/ada'
const SHOP = '/work/shop'
const user = { userId: 'u1' }
const inShop = { userId: 'u1', projectId: 'p1' }
const OFFICIAL_DIR = `${HOME}/.claude/plugins/marketplaces/claude-plugins-official`
const ACME_DIR = `${HOME}/.claude/plugins/marketplaces/acme-tools`
const raw = (repo: string) =>
  `https://raw.githubusercontent.com/${repo}/HEAD/.claude-plugin/marketplace.json`

const official: FakeMarketplace = {
  name: 'claude-plugins-official',
  source: 'github',
  repo: 'anthropics/claude-plugins-official',
  installLocation: OFFICIAL_DIR,
}
const acme: FakeMarketplace = {
  name: 'acme-tools',
  source: 'github',
  repo: 'acme/tools',
  installLocation: ACME_DIR,
}
const localixAdded: FakeMarketplace = {
  name: 'localix',
  source: 'github',
  repo: 'localixai/localix-marketplace',
  installLocation: `${HOME}/.claude/plugins/marketplaces/localix`,
}

const files: Record<string, string> = {
  // Claude Code's clone of Localix's marketplace, once it has added it.
  [`${HOME}/.claude/plugins/marketplaces/localix/.claude-plugin/marketplace.json`]: '',
  [`${OFFICIAL_DIR}/.claude-plugin/marketplace.json`]: JSON.stringify({
    name: 'claude-plugins-official',
    owner: { name: 'Anthropic' },
    plugins: [
      {
        name: 'pr-review',
        description: 'Reviews pull requests',
        version: '1.2.0',
        author: { name: 'Anthropic' },
        category: 'development',
        keywords: ['review', 'git'],
        source: './plugins/pr-review',
      },
      {
        name: 'context7',
        description: 'Library docs',
        source: {
          source: 'git-subdir',
          url: 'https://github.com/upstash/context7.git',
          path: 'p',
          sha: 'e599fbcef8b3aa',
        },
      },
      {
        name: 'runner',
        description: 'Installs by running a command',
        source: { source: 'command' },
      },
    ],
  }),
  [`${OFFICIAL_DIR}/plugins/pr-review/README.md`]: '# PR review\n\nReads the diff.',
  [`${ACME_DIR}/.claude-plugin/marketplace.json`]: JSON.stringify({
    name: 'acme-tools',
    owner: { name: 'Acme' },
    plugins: [{ name: 'lint', description: 'Lints', version: '0.3.0', source: './lint' }],
  }),
}

const remote: Record<string, string> = {
  [raw('localixai/localix-marketplace')]: JSON.stringify({
    name: 'localix',
    owner: { name: 'Localix' },
    plugins: [
      {
        name: 'mini-apps',
        description: 'Make mini apps',
        version: '0.2.0',
        source: './plugins/mini-apps',
        localix: { featured: true },
      },
    ],
  }),
  [raw('localixai/localix-community')]: JSON.stringify({
    name: 'localix-community',
    owner: { name: 'Localix Community' },
    plugins: [
      {
        name: 'notes',
        description: 'Notes',
        author: 'Grace',
        source: { source: 'github', repo: 'grace/notes' },
      },
    ],
  }),
}

files[`${HOME}/.claude/plugins/marketplaces/localix/.claude-plugin/marketplace.json`] =
  remote[raw('localixai/localix-marketplace')]!

function setup(opts: Parameters<typeof fakeClaude>[0] = {}) {
  const claude = fakeClaude({
    known: [official, acme],
    adds: { 'localixai/localix-marketplace': localixAdded },
    ...opts,
  })
  const fetched: string[] = []
  const provider = createClaudePluginStoreProvider({
    run: claude.run,
    home: HOME,
    resolveProjectCwd: async (_userId, projectId) => (projectId === 'p1' ? SHOP : null),
    readText: async (path) => {
      const text = files[path]
      if (text === undefined) throw Object.assign(new Error(`ENOENT: ${path}`), { code: 'ENOENT' })
      return text
    },
    fetchText: async (url) => {
      fetched.push(url)
      const text = remote[url]
      if (text === undefined) throw new Error(`${url} answered 404`)
      return text
    },
  })
  let heard = 0
  provider.subscribe(() => heard++)
  return { claude, provider, fetched, heard: () => heard }
}

const byId = (listings: readonly Listing[], id: string) =>
  listings.find((listing) => listing.ref.id === id)
const userInstall: FakeInstall = {
  id: 'pr-review@claude-plugins-official',
  version: '1.0.0',
  scope: 'user',
  enabled: true,
}

describe('plugins in the Store, from their marketplaces', () => {
  test('each source’s plugins are listed as name@marketplace, from disk or from GitHub', async () => {
    const { provider, fetched } = setup()
    const { listings, problems } = await provider.listings(user)
    expect(listings.map((listing) => listing.ref.id).sort()).toEqual([
      'context7@claude-plugins-official',
      'lint@acme-tools',
      'mini-apps@localix',
      'notes@localix-community',
      'pr-review@claude-plugins-official',
    ])
    // Claude Code keeps the official marketplace on disk; Localix's is read from GitHub.
    expect(fetched).not.toContain(raw('anthropics/claude-plugins-official'))
    expect(fetched).toContain(raw('localixai/localix-marketplace'))
    expect(problems).toEqual([
      'Claude community: ' + `${raw('anthropics/claude-plugins-community')} answered 404`,
    ])
  })

  test('a listing says who publishes it, how far its source is trusted, and what it is', async () => {
    const { listings } = await setup().provider.listings(user)
    expect(byId(listings, 'pr-review@claude-plugins-official')).toMatchObject({
      ref: { kind: 'plugin', id: 'pr-review@claude-plugins-official' },
      displayName: 'pr-review',
      summary: 'Reviews pull requests',
      version: '1.2.0',
      category: 'development',
      tags: ['review', 'git'],
      publisher: { name: 'Anthropic', verified: true },
      source: { id: 'claude-plugins-official', label: 'Claude plugins', trust: 'official' },
      origin: 'git:github.com/anthropics/claude-plugins-official#plugins/pr-review',
      installs: [],
    })
    expect(byId(listings, 'context7@claude-plugins-official')?.version).toBe('e599fbcef8b3')
    expect(byId(listings, 'mini-apps@localix')).toMatchObject({ featured: true })
    expect(byId(listings, 'notes@localix-community')).toMatchObject({
      publisher: { name: 'Grace', verified: false },
      source: { trust: 'community' },
      origin: 'git:github.com/grace/notes',
    })
    expect(byId(listings, 'lint@acme-tools')?.source.trust).toBe('community')
    // A plugin that installs by running a command is never offered.
    expect(byId(listings, 'runner@claude-plugins-official')).toBeUndefined()
  })

  test('what Claude Code installed for the person shows, with the update its marketplace offers', async () => {
    const { listings } = await setup({ installed: [userInstall] }).provider.listings(user)
    expect(byId(listings, 'pr-review@claude-plugins-official')?.installs).toEqual([
      { scope: 'user', version: '1.0.0', enabled: true, updateTo: '1.2.0' },
    ])
  })

  test('without Claude Code the plugins are still listed, each saying it cannot be installed', async () => {
    const { provider } = setup({ missing: true })
    const { listings, problems } = await provider.listings(user)
    expect(byId(listings, 'mini-apps@localix')?.incompatible).toBe(CLAUDE_MISSING)
    expect(problems).toContain(CLAUDE_MISSING)
    await expect(provider.plan('mini-apps@localix', 'user', user)).rejects.toMatchObject({
      code: 'claude_code_missing',
      message: CLAUDE_MISSING,
    })
    await expect(
      provider.install('mini-apps@localix', 'user', { plan: true }, user),
    ).rejects.toMatchObject({ code: 'claude_code_missing' })
  })

  test('a page reads the plugin’s README where Claude Code keeps its marketplace', async () => {
    const detail = await setup().provider.detail('pr-review@claude-plugins-official', user)
    expect(detail.readme).toBe('# PR review\n\nReads the diff.')
    expect(detail.facts).toContainEqual({ label: 'Marketplace', value: 'claude-plugins-official' })
    expect((await setup().provider.detail('mini-apps@localix', user)).readme).toBeNull()
  })
})

describe('installing into Claude Code', () => {
  test('for the person: the marketplace is added first, then the plugin, in the home folder', async () => {
    const { provider, claude, heard } = setup()
    const plan = await provider.plan('mini-apps@localix', 'user', user)
    expect(plan).toMatchObject({ scope: 'user', needsConsent: false })
    expect(plan.warnings).toContain('Adds the localix marketplace to Claude Code first')
    const release = claude.holdInstalls()
    await provider.install('mini-apps@localix', 'user', { plan: false }, user)
    const running = byId((await provider.listings(user)).listings, 'mini-apps@localix')
    expect(running?.job).toMatchObject({ action: 'install', phase: 'installing' })
    release()
    await provider.settled()
    expect(claude.calls.filter((call) => !call.args.includes('list'))).toEqual([
      {
        args: 'plugin marketplace add localixai/localix-marketplace --sparse .claude-plugin plugins --json',
        cwd: HOME,
      },
      { args: 'plugin install mini-apps@localix --scope user --json', cwd: HOME },
    ])
    const done = byId((await provider.listings(user)).listings, 'mini-apps@localix')
    expect(done?.job).toBeUndefined()
    expect(done?.installs).toEqual([{ scope: 'user', version: '1.0.0', enabled: true }])
    expect(heard()).toBeGreaterThan(0)
  })

  test('for a project: Claude Code’s project scope, run in the project’s folder', async () => {
    const { provider, claude } = setup()
    await provider.install('pr-review@claude-plugins-official', 'project', { plan: false }, inShop)
    await provider.settled()
    expect(claude.calls.at(-1)).toEqual({
      args: 'plugin install pr-review@claude-plugins-official --scope project --json',
      cwd: SHOP,
    })
    expect(await provider.projectInstalls(inShop)).toEqual([
      {
        id: 'pr-review@claude-plugins-official',
        installs: [{ scope: 'project', version: '1.0.0', enabled: true, updateTo: '1.2.0' }],
      },
    ])
    const mine = byId((await provider.listings(user)).listings, 'pr-review@claude-plugins-official')
    expect(mine?.installs).toEqual([])
    await expect(
      provider.install('lint@acme-tools', 'project', { plan: true }, user),
    ).rejects.toMatchObject({ code: 'plugin_project_required' })
  })

  test('a publisher Localix does not verify is installed only once the person said yes', async () => {
    const { provider, claude } = setup()
    expect((await provider.plan('lint@acme-tools', 'user', user)).needsConsent).toBe(true)
    await expect(
      provider.install('lint@acme-tools', 'user', { plan: false }, user),
    ).rejects.toMatchObject({ code: 'plugin_unverified' })
    expect(claude.calls.some((call) => call.args.startsWith('plugin install'))).toBe(false)
    await provider.install('lint@acme-tools', 'user', { plan: true }, user)
    await provider.settled()
    expect(claude.installed.map((install) => install.id)).toContain('lint@acme-tools')
  })

  test('an install Claude Code refuses stays on the listing with its message', async () => {
    const { provider } = setup({ failing: { 'lint@acme-tools': 'Plugin lint not found' } })
    await provider.install('lint@acme-tools', 'user', { plan: true }, user)
    await provider.settled()
    expect(byId((await provider.listings(user)).listings, 'lint@acme-tools')?.job).toEqual({
      action: 'install',
      phase: 'failed',
      error: 'Plugin lint not found',
    })
  })

  test('update, switch and remove reach Claude Code in the install’s own scope and folder', async () => {
    const shopInstall: FakeInstall = { ...userInstall, scope: 'project', projectPath: SHOP }
    const { provider, claude } = setup({ installed: [userInstall, shopInstall] })
    const id = 'pr-review@claude-plugins-official'
    await provider.update(id, 'user', user)
    await provider.settled()
    await provider.setEnabled(id, 'project', false, inShop)
    await provider.remove(id, 'project', inShop)
    const writes = claude.calls.filter((call) => !call.args.includes('list'))
    expect(writes).toEqual([
      { args: `plugin update ${id} --scope user --json`, cwd: HOME },
      { args: `plugin disable ${id} --scope project --json`, cwd: SHOP },
      { args: `plugin uninstall ${id} --scope project --json`, cwd: SHOP },
    ])
    await expect(provider.remove(id, 'project', inShop)).rejects.toMatchObject({
      code: 'plugin_command_failed',
    })
  })
})

describe('the marketplaces as sources', () => {
  test('Localix’s defaults, then the person’s own Claude Code marketplaces', async () => {
    const sources = await setup().provider.sources()
    expect(sources.map(({ id, builtIn, trust }) => ({ id, builtIn, trust }))).toEqual([
      { id: 'localix', builtIn: true, trust: 'localix' },
      { id: 'localix-community', builtIn: true, trust: 'community' },
      { id: 'claude-plugins-official', builtIn: true, trust: 'official' },
      { id: 'claude-community', builtIn: true, trust: 'community' },
      { id: 'acme-tools', builtIn: false, trust: 'community' },
    ])
    expect(sources.find((source) => source.id === 'claude-community')?.problem).toContain('404')
    expect(sources.find((source) => source.id === 'acme-tools')).toMatchObject({
      kind: 'plugin',
      label: 'acme-tools',
      url: 'acme/tools',
      count: 1,
    })
  })

  test('a marketplace whose folder lost its file says so in a sentence', async () => {
    const gone: FakeMarketplace = {
      ...acme,
      name: 'gone',
      repo: 'ada/gone',
      installLocation: '/nowhere',
    }
    const { provider } = setup({ known: [official, acme, gone] })
    const source = (await provider.sources()).find((it) => it.id === 'gone')
    expect(source?.problem).toBe('Its folder holds no .claude-plugin/marketplace.json')
    expect((await provider.listings(user)).problems).toContain(
      'gone: Its folder holds no .claude-plugin/marketplace.json',
    )
  })

  test('a source is added to and removed from Claude Code; Localix’s own are kept', async () => {
    const { provider, claude } = setup({
      adds: { 'grace/plugins': { ...acme, name: 'grace', repo: 'grace/plugins' } },
    })
    await provider.addSource('grace/plugins')
    expect(claude.known.map((it) => it.name)).toContain('grace')
    await provider.removeSource('acme-tools')
    expect(claude.known.map((it) => it.name)).not.toContain('acme-tools')
    await expect(provider.removeSource('localix')).rejects.toMatchObject({
      code: 'plugin_source_built_in',
    })
    await expect(provider.addSource('nobody/nothing')).rejects.toMatchObject({
      code: 'plugin_command_failed',
      message: 'No marketplace at nobody/nothing',
    })
  })

  test('a refresh asks Claude Code to update its marketplaces and reads them again', async () => {
    const { provider, claude, fetched } = setup()
    await provider.listings(user)
    const before = fetched.length
    await provider.refresh()
    await provider.listings(user)
    expect(claude.calls.map((call) => call.args)).toContain('plugin marketplace update')
    expect(fetched.length).toBeGreaterThan(before)
  })
})

describe('an update', () => {
  test('is offered for a newer version, or for another commit, never for an older one', () => {
    expect(offersUpdate('1.2.0', '1.0.0')).toBe(true)
    expect(offersUpdate('0.2.0', '1.0.0')).toBe(false)
    expect(offersUpdate('1.0.0', '1.0.0')).toBe(false)
    expect(offersUpdate('e599fbcef8b3', 'a1b2c3d4e5f6')).toBe(true)
    expect(offersUpdate('1.2.0', 'e599fbcef8b3')).toBe(false)
    expect(offersUpdate(undefined, '1.0.0')).toBe(false)
  })
})
