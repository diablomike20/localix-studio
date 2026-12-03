import path from 'node:path'
import { createHash } from 'node:crypto'

import { isPathWithin } from '../../lib/path-containment'
import { buildInjectedPreviewUrl, ensureStaticServer } from './preview-probe'
import { isFrameBlocked, isLocalFileRef, localFileRefPath } from './open-preview-detect'

/** What a person asked to preview, in a project. */
export interface OpenPreviewInput {
  /** The project folder: a file to serve has to be inside it. */
  projectDir: string
  /** A dev server's http(s) URL, or a local file (absolute, relative to the project, `file://`). */
  url: string
  /** For a file inside a static site: the directory to serve, so links and assets resolve. */
  root?: string
  title?: string
  /** Opaque scope of the tab's id: the same project opening the same target reuses its tab. */
  scope: string
}

export type OpenPreviewResult =
  | {
      ok: true
      url: string
      previewId: string
      title: string
      /** Strictly increasing, so the window reloads the tab when the same target is opened again. */
      version: number
      servedFile?: string
      rootDir?: string
      /** A local dev server's page through the probe-injecting proxy, for comments on it. */
      injectUrl?: string
      frameBlocked: boolean
      /** A local address that did not answer when opened (the reason). The tab opens all the same. */
      unreachable?: string
    }
  | { ok: false; reason: string }

let lastVersion = 0

/**
 * The tab a target opens in, derived rather than remembered: the same scope opening the same dev
 * server (its origin) or the same served folder (not its ephemeral port) lands in the same tab.
 * Opaque, so a URL is never an id.
 */
export function previewTabId(scope: string, target: string): string {
  return createHash('sha256').update(`${scope}\0${target}`).digest('hex').slice(0, 32)
}

/**
 * Open a live preview of a running server, or of a local HTML file served from a static server
 * rooted at its folder. The folder served is the boundary that matters: a file outside the
 * project would put an arbitrary directory on a local port, so both the file and a requested root
 * must stay inside the project.
 */
export async function openPreview(input: OpenPreviewInput): Promise<OpenPreviewResult> {
  const requested = input.url.trim()
  if (!requested) return { ok: false, reason: 'Nothing to preview.' }
  let target = requested
  let servedFile: string | undefined
  let rootDir: string | undefined

  if (isLocalFileRef(target)) {
    const project = path.resolve(input.projectDir)
    const filePath = localFileRefPath(target)
    const abs = path.resolve(project, filePath)
    if (!isPathWithin(project, abs)) {
      return { ok: false, reason: `${abs} is outside the project folder ${project}.` }
    }
    const root = input.root ? path.resolve(project, input.root) : undefined
    if (root && !isPathWithin(project, root)) {
      return { ok: false, reason: 'The preview root must stay inside the project folder.' }
    }
    if (root && !isPathWithin(root, abs)) {
      return { ok: false, reason: `${abs} is not inside the root ${root}.` }
    }
    if (!(await Bun.file(abs).exists())) return { ok: false, reason: `No such file: ${abs}` }
    const dir = root ?? path.dirname(abs)
    const name = root ? path.relative(root, abs).split(path.sep).join('/') : path.basename(abs)
    const port = ensureStaticServer(dir)
    target = `http://localhost:${port}/${name.split('/').map(encodeURIComponent).join('/')}`
    servedFile = name
    rootDir = dir
  }

  let parsed: URL
  try {
    parsed = new URL(target)
  } catch {
    return { ok: false, reason: `Not a URL or a file: ${requested}` }
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      reason: `Only http(s) addresses and local files open, not ${parsed.protocol}`,
    }
  }
  // On Windows the packaged app itself is served at http(s)://tauri.localhost; a tab must never
  // load the app's own origin.
  if (parsed.hostname.replace(/\.$/, '') === 'tauri.localhost') {
    return { ok: false, reason: `Refused to open the app's own origin: ${parsed.host}` }
  }

  // A local page shows in an iframe, so read whether it refuses framing; best effort, since an
  // address that does not answer opens all the same and shows what it returns. A remote page
  // opens in the system WebView, where framing headers do not apply.
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
  let frameBlocked = false
  let unreachable: string | undefined
  if (!servedFile && localHost) {
    const response = await fetch(parsed.href, {
      redirect: 'follow',
      signal: AbortSignal.timeout(2500),
    }).catch((error: unknown) => {
      unreachable = describeFetchFailure(error)
      return null
    })
    if (response) {
      frameBlocked = isFrameBlocked(response.headers)
      void response.body?.cancel().catch(() => {})
    }
  }

  const version = Math.max(Date.now(), lastVersion + 1)
  lastVersion = version
  return {
    ok: true,
    url: parsed.href,
    previewId: previewTabId(input.scope, rootDir ? `folder:${rootDir}` : parsed.origin),
    title: input.title ?? parsed.host,
    version,
    ...(servedFile ? { servedFile, rootDir } : {}),
    ...(!servedFile && localHost ? { injectUrl: buildInjectedPreviewUrl(parsed.href) } : {}),
    frameBlocked,
    ...(unreachable ? { unreachable } : {}),
  }
}

function describeFetchFailure(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code
  if (code === 'ConnectionRefused' || code === 'ECONNREFUSED') return 'connection refused'
  if (error instanceof Error && error.name === 'TimeoutError') return 'no response within 2.5 s'
  return error instanceof Error && error.message ? error.message : 'no response'
}
