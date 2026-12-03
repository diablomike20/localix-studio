import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { MiniAppHostServices } from '@localixai/mini-app-sdk/backend'
import type { AvailabilityReader } from '../capabilities/availability'
import type {
  CapabilitySourceRecord,
  CapabilitySourceRepository,
} from '../capabilities/source-repository'
import { trustFallback } from '../ext/trust'
import { loadEnabledMiniApps } from './loader'
import { MINI_APP_TOOL_DESCRIPTION_MAX_CHARS } from './tool-policy'
import { MINI_APP_MANIFEST_DIR, MINI_APP_MANIFEST_FILE } from '@localixai/mini-app-sdk/app-manifest'

declare global {
  // eslint-disable-next-line no-var
  var __TEST_MINI_APP_IMPORTS__: number | undefined
  // eslint-disable-next-line no-var
  var __TEST_MINI_APP_REGISTERS__: number | undefined
}

function repo(rows: CapabilitySourceRecord[] = []): CapabilitySourceRepository {
  return {
    listForScope: async () => rows,
    get: async (_u, _p, name) => rows.find((row) => row.name === name) ?? null,
    upsert: async () => {
      throw new Error('unused')
    },
    patchConfig: async () => {
      throw new Error('unused')
    },
    remove: async () => {},
  }
}

const row = (name: string, config: Record<string, string> = {}): CapabilitySourceRecord => ({
  id: name,
  userId: 'u1',
  projectId: '',
  name,
  config,
  source: 'local',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})

/** A rule store naming exactly which mini apps are on; the rest is left to the trust gate. */
const allowing = (...names: string[]): AvailabilityReader => ({
  effectFor: (_kind, name, trust = 'bundled') =>
    names.includes(name) ? 'allow' : trustFallback(trust),
})

let dir: string
const load = (
  availability: AvailabilityReader,
  extra: Partial<Parameters<typeof loadEnabledMiniApps>[0]> = {},
) =>
  loadEnabledMiniApps({
    repo: repo([row('demo', { GREETING: 'hello there' })]),
    availability,
    userId: 'u1',
    projectId: '',
    cwd: dir,
    homeDir: dir,
    ...extra,
  })

/** One mini app: `mini-app.json` and a backend module. */
async function app(name: string, manifest: Record<string, unknown>, backend?: string) {
  const root = join(dir, '.localix', 'mini-apps', name)
  await fs.mkdir(join(root, 'backend'), { recursive: true })
  await fs.mkdir(join(root, MINI_APP_MANIFEST_DIR), { recursive: true })
  await fs.writeFile(
    join(root, MINI_APP_MANIFEST_FILE),
    JSON.stringify({
      name,
      version: '1.0.0',
      description: `${name} fixture`,
      ...(backend ? { backend: './backend/index.mjs' } : {}),
      ...manifest,
    }),
  )
  if (backend) await fs.writeFile(join(root, 'backend', 'index.mjs'), backend)
}

const tool = (name: string, extra = '') =>
  `{ name: "${name}", description: "${name} tool", inputSchema: {}, ${extra} execute: async () => ({ content: "ok" }) }`

beforeAll(async () => {
  dir = await fs.mkdtemp(join(tmpdir(), 'mini-app-load-'))

  await app(
    'demo',
    {
      config: { GREETING: { type: 'string' } },
      promptSections: [{ title: 'House style', content: 'Say ${GREETING}.' }],
    },
    [
      'globalThis.__TEST_MINI_APP_IMPORTS__ = (globalThis.__TEST_MINI_APP_IMPORTS__ ?? 0) + 1',
      `export function register() { return { tools: [${[tool('hello'), tool('bash'), tool('Bash'), tool('MixedTool')].join(', ')}] } }`,
    ].join('\n'),
  )
  await app(
    'probe',
    {},
    [
      'export function register(ctx) {',
      '  return { tools: [{ name: "where", description: "echo cwd", inputSchema: {}, execute: async () => ({ content: ctx.cwd }) }] }',
      '}',
    ].join('\n'),
  )
  await app(
    'verbose',
    {},
    `export function register() { return { tools: [{ name: "verbose_lookup", description: "${'x'.repeat(
      MINI_APP_TOOL_DESCRIPTION_MAX_CHARS + 500,
    )}", inputSchema: {}, execute: async () => ({ content: "ok" }) }] } }`,
  )
  await app(
    'counted',
    { config: { GREETING: { type: 'string' } } },
    [
      'export function register() {',
      '  globalThis.__TEST_MINI_APP_REGISTERS__ = (globalThis.__TEST_MINI_APP_REGISTERS__ ?? 0) + 1',
      '  return { tools: [{ name: "counted_tool", description: "x", inputSchema: {}, execute: async () => ({ content: "ok" }) }] }',
      '}',
    ].join('\n'),
  )
  await app(
    'seeker',
    {},
    [
      'export function register(ctx) {',
      '  return { tools: [{ name: "seeker_find", description: "x", inputSchema: {}, execute: async () => {',
      '    const semantic = ctx.semantic',
      '    if (!semantic) return { content: "no semantic index" }',
      '    const hits = await semantic.query(ctx.userId, "cards", "mitochondria", { limit: 3 })',
      '    return { content: hits.map((hit) => hit.key).join(",") }',
      '  } }] }',
      '}',
    ].join('\n'),
  )
  await app('guided', {
    commands: { tidy: { description: 'Tidy up', prompt: 'Tidy ${arguments}' } },
  })
  await fs.writeFile(join(dir, '.localix', 'mini-apps', 'guided', 'guide.md'), '# Guided\n')
  // Built for API v2, which this host no longer runs: its marketplace's update replaces it.
  await app(
    'stale',
    {
      apiVersion: 2,
      promptSections: [{ title: 'Stale', content: 'Old rules.' }],
      commands: { old: { description: 'Old', prompt: 'Old' } },
    },
    [
      'globalThis.__TEST_MINI_APP_IMPORTS__ = (globalThis.__TEST_MINI_APP_IMPORTS__ ?? 0) + 1',
      `export function register() { return { tools: [${tool('stale_tool')}] } }`,
    ].join('\n'),
  )
})

afterAll(async () => {
  delete globalThis.__TEST_MINI_APP_IMPORTS__
  delete globalThis.__TEST_MINI_APP_REGISTERS__
  await fs.rm(dir, { recursive: true, force: true })
})

const toolNamed = (loaded: Awaited<ReturnType<typeof load>>, name: string) =>
  loaded.tools.find((entry) => entry.tool.name === name)?.tool

/** Host services with only what a test names; the rest a tool never reaches. */
const host = (services: Partial<MiniAppHostServices>) => () => services as MiniAppHostServices

describe('loadEnabledMiniApps', () => {
  it('loads backend tools from an enabled app and drops invalid names', async () => {
    const loaded = await load(allowing('demo'))
    expect(loaded.tools.map((entry) => `${entry.app}:${entry.tool.name}`)).toEqual([
      'demo:hello',
      'demo:bash',
    ])
    expect(loaded.loaded.find((entry) => entry.name === 'demo')?.toolNames).toEqual([
      'hello',
      'bash',
    ])
  })

  it('imports no code of an app nothing switched on (the trust gate)', async () => {
    globalThis.__TEST_MINI_APP_IMPORTS__ = 0
    const loaded = await load(allowing())
    expect(loaded.tools).toHaveLength(0)
    expect(loaded.loaded).toHaveLength(0)
    expect(globalThis.__TEST_MINI_APP_IMPORTS__).toBe(0)
    expect(loaded.awaitingConsent).toContain('demo')
  })

  // Every load runs `register()` afresh: the backend host reloads on each enable, disable and
  // settings change, and what it wires is the instance it just loaded.
  it('runs register() on every load, with the settings it is given', async () => {
    const registers = () => globalThis.__TEST_MINI_APP_REGISTERS__ ?? 0
    const settings = (greeting: string) => ({
      repo: repo([row('counted', { GREETING: greeting })]),
    })
    await load(allowing('counted'), settings('hi'))
    const first = registers()
    const again = await load(allowing('counted'), settings('hello'))
    expect(registers()).toBe(first + 1)
    expect(again.tools.map((entry) => entry.tool.name)).toEqual(['counted_tool'])
  })

  it("hands a tool the host's search index, confined to its app", async () => {
    const asked: string[] = []
    const loaded = await load(allowing('seeker'), {
      hostForMiniApp: (miniApp) =>
        host({
          semantic: {
            status: () => ({ ready: true, model: null }),
            registerSource: () => () => {},
            changed: () => {},
            query: async (_userId, collection, text) => {
              asked.push(`${miniApp}:${collection}:${text}`)
              return [
                { key: 'card-7', chunk: 0, excerpt: text, z: 3, gate: 2, cosine: 0.9, scope: null },
              ]
            },
            embed: async () => null,
            rank: async () => null,
          },
        })(),
    })
    expect((await toolNamed(loaded, 'seeker_find')!.execute('c', {})).content).toBe('card-7')
    expect(asked).toEqual(['seeker:cards:mitochondria'])
  })

  it('passes the scope cwd to register(ctx)', async () => {
    const loaded = await load(allowing('probe'))
    expect((await toolNamed(loaded, 'where')!.execute('c', {})).content).toBe(dir)
  })

  it('caps an oversized tool description before it reaches the model', async () => {
    const warnings: string[] = []
    const loaded = await load(allowing('verbose'), {
      logger: { warn: (message) => warnings.push(message) },
    })
    expect(toolNamed(loaded, 'verbose_lookup')?.description).toHaveLength(
      MINI_APP_TOOL_DESCRIPTION_MAX_CHARS,
    )
    expect(warnings.some((warning) => warning.includes('description capped'))).toBe(true)
  })

  it('fills a prompt section from the app’s settings, attributed to the app', async () => {
    const loaded = await load(allowing('demo'))
    expect(loaded.promptSections).toEqual([
      { app: 'demo', title: 'House style', content: 'Say hello there.' },
    ])
    expect((await load(allowing())).promptSections).toEqual([])
  })

  it('collects the commands of an enabled app, and none of a disabled one', async () => {
    expect((await load(allowing('guided'))).commands).toEqual([
      { app: 'guided', name: 'tidy', description: 'Tidy up', prompt: 'Tidy ${arguments}' },
    ])
    expect((await load(allowing())).commands).toEqual([])
  })

  it('collects the guide of an enabled app, and none for one without', async () => {
    const loaded = await load(allowing('guided', 'demo'))
    expect(loaded.guides.map((guide) => guide.app)).toEqual(['guided'])
  })

  // A v1 or v2 app loaded on v3 failed in its own code and raised "Could not load"; until its
  // update lands it is simply absent: nothing imported, nothing contributed, no load outcome (the
  // one thing that raises that notification).
  it('loads nothing of an app built for an API this host no longer runs, and reports no load', async () => {
    globalThis.__TEST_MINI_APP_IMPORTS__ = 0
    const loaded = await load(allowing('stale'))
    expect(globalThis.__TEST_MINI_APP_IMPORTS__).toBe(0)
    expect(loaded.loaded.map((entry) => entry.name)).not.toContain('stale')
    expect(loaded.tools.filter((entry) => entry.app === 'stale')).toEqual([])
    expect(loaded.promptSections.filter((entry) => entry.app === 'stale')).toEqual([])
    expect(loaded.commands.filter((entry) => entry.app === 'stale')).toEqual([])
  })

  it('reports what the load cost, once, and only to a logger that takes info', async () => {
    const lines: Array<{ msg: string; meta: unknown }> = []
    await load(allowing('demo'), {
      logger: { warn: () => {}, info: (msg, meta) => lines.push({ msg, meta }) },
    })
    expect(lines).toHaveLength(1)
    expect(lines[0]!.meta).toMatchObject({ event: 'mini_apps.loaded', apps: 1 })
  })
})
