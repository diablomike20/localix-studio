import { readdirSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { addEdge, cyclicEdges, importsOf, repoRoot, type Rule, type Source } from './kit'

/** Package rules: A1 (no package cycle), A3 (no provider SDK in the host: models live behind localixd). */

const PROVIDER_SDK = [/^ai(?:\/|$)/u, /^@ai-sdk\//u, /^@openrouter\//u, /^@opencode-ai\//u]
const isProviderSdk = (spec: string) => PROVIDER_SDK.some((pattern) => pattern.test(spec))

/** Every workspace package manifest, as a source whose `raw` is the JSON. */
export function loadManifests(): Source[] {
  const manifests: Source[] = []
  for (const group of ['apps', 'packages']) {
    if (!existsSync(join(repoRoot, group))) continue
    for (const name of readdirSync(join(repoRoot, group))) {
      const file = `${group}/${name}/package.json`
      const path = join(repoRoot, file)
      if (!existsSync(path)) continue
      const raw = readFileSync(path, 'utf8')
      manifests.push({ file, raw, code: raw })
    }
  }
  return manifests
}

type Manifest = { name: string } & Partial<Record<DependencyField, Record<string, string>>>
type DependencyField = 'dependencies' | 'peerDependencies' | 'devDependencies'
const DEPENDENCY_FIELDS: DependencyField[] = ['dependencies', 'peerDependencies', 'devDependencies']

export const A1_PACKAGE_CYCLES: Rule = {
  id: 'A1',
  fix: 'break the package cycle: move the shared piece down into a lower package, or invert it behind a port',
  detect(manifests) {
    const packages = manifests.map((source) => JSON.parse(source.raw) as Manifest)
    const names = new Set(packages.map((manifest) => manifest.name))
    const graph = new Map<string, Set<string>>()
    for (const manifest of packages) {
      graph.set(manifest.name, graph.get(manifest.name) ?? new Set())
      for (const field of DEPENDENCY_FIELDS) {
        for (const dependency of Object.keys(manifest[field] ?? {})) {
          if (names.has(dependency)) addEdge(graph, manifest.name, dependency)
        }
      }
    }
    return cyclicEdges(graph).map((edge) => `package cycle ${edge}`)
  },
}

export const A3_NO_PROVIDER_SDK: Rule = {
  id: 'A3',
  fix: 'reach a model through localixd (the ACP endpoint), never through a provider SDK in the host',
  detect(sources) {
    const found: string[] = []
    for (const source of sources) {
      for (const { spec } of importsOf(source)) {
        if (isProviderSdk(spec)) found.push(`${source.file} imports ${spec}`)
      }
    }
    return found
  },
}
