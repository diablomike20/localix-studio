/**
 * THE boundaries: features the chat host relies on must not import the host — `features/localixd`,
 * Studio's host of localixd's chats — not even a type.
 *
 *   - `realtime` carries the chat pages over the window's socket. It states the host as the
 *     structural port it uses (`RealtimeChat`), so the socket and the host change apart.
 *   - `mini-apps` reads a session and wakes one; `mcp-server` is the endpoint every chat's
 *     harness reaches the mini apps' tools through. Both are what chats are built ON, so an import
 *     back would make the host and its services one knot.
 *
 * A cycle of imports is a cycle of knowledge: neither side can change a shape without reading
 * the other. So the direction is fixed — the composition root hands these features the host's
 * functions; they state their own shapes and never reach back.
 *
 * The honest-lint mechanics (comment stripping, recursive walk, liveness floor, planted positive
 * control) live once in `lib/source-lint.ts`; this file supplies only the detector.
 */
import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { dirname, join } from 'node:path'
import { assertPositiveControl, scanSources, type SourceFile } from '../lib/source-lint'

// Walks the whole source tree: seconds under a parallel run of every package, not milliseconds.
setDefaultTimeout(30_000)

const FEATURES_DIR = dirname(Bun.fileURLToPath(import.meta.url))

/** Each guarded feature, with a floor proving the walk found its tree. */
const GUARDED = [
  { feature: 'realtime', minFiles: 6 },
  { feature: 'mini-apps', minFiles: 60 },
  { feature: 'mcp-server', minFiles: 3 },
] as const

/** Every module specifier a file depends on: static imports, re-exports and dynamic imports. */
function specifiers(code: string): string[] {
  const statics = [...code.matchAll(/^\s*(?:import|export)\s[\s\S]*?\bfrom\s*['"]([^'"]+)['"]/gm)]
  const dynamics = [...code.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)]
  return [...statics, ...dynamics].map((m) => m[1] as string)
}

/** Does this specifier resolve into `features/localixd`? */
const isHostModule = (spec: string) => /^\.\.?\/(?:\.\.\/)*localixd(\/|$)/.test(spec)

async function hostImports(root: string, minFiles = 1): Promise<string[]> {
  const sources = await scanSources({
    root,
    include: ['**/*.ts'],
    skip: (f) => f.endsWith('.test.ts'),
    // Liveness: "no offender" means something only if the walk found the tree.
    minFiles,
  })
  return sources.flatMap((s: SourceFile) =>
    specifiers(s.code)
      .filter(isHostModule)
      .map((spec) => `${s.file}: ${spec}`),
  )
}

describe('features the chat host relies on must not import features/localixd', () => {
  for (const { feature, minFiles } of GUARDED) {
    test(`${feature}: no import of any kind crosses the boundary`, async () => {
      expect(await hostImports(join(FEATURES_DIR, feature), minFiles)).toEqual([])
    })
  }

  test('positive control — a TYPE import of the host fires, planted on disk', async () => {
    await assertPositiveControl({
      subject: 'a type-only import of features/localixd',
      // Nested, so a walk that stopped recursing is caught.
      file: 'socket/chat-page.ts',
      offender: "import type { LocalixdHost } from '../../localixd/host'\n",
      detect: hostImports,
      // Neighbouring features are not the host; the detector must stay silent on them.
      scaffold: {
        'clean.ts':
          "import { ApiError } from '../../lib/errors'\nimport type { X } from '../localixd-old/x'\n",
      },
    })
  })

  test('re-exports and dynamic imports count too', () => {
    expect(specifiers("export type { Host } from '../localixd/host'\n")).toEqual([
      '../localixd/host',
    ])
    expect(specifiers("const m = await import('../localixd/bridge')\n")).toEqual([
      '../localixd/bridge',
    ])
    expect(isHostModule('../localixd')).toBe(true)
    expect(isHostModule('../../localixd/daemon/process')).toBe(true)
    expect(isHostModule('../localixd-old/x')).toBe(false)
    expect(isHostModule('@localix-ai/localixd-sdk')).toBe(false)
  })
})
