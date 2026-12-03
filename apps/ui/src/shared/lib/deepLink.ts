// ── Deep links: localix:// → in-app hash route ────────────────────────────────
// The `localix` scheme is registered by the Tauri shell (tauri.conf.json
// miniApps.deep-link.desktop.schemes). Incoming URLs are forwarded from Rust into
// the webview, which calls installDeepLinkHandler's callback with the raw URL.
// This module owns the pure URL→route grammar (shell-agnostic, unit-testable).
//
// Grammar is deliberately tiny — a foundation, not a router:
//   localix://project/<id>        → switch the active project (#/project/<id>; the
//                                   UI's URL→store sync selects the project)
//   localix://ui/work-item/<…>    → open that tab through the UI navigation
//   localix://open?path=<abs>     → open a filesystem PATH: a directory becomes a
//                                   project (created if none exists for it), a file
//                                   opens in the editor without touching the project.
//                                   Unlike the routes above this can't map to a static
//                                   hash — it needs a server round-trip (file or
//                                   directory?) — so it surfaces as an `open` INTENT
//                                   the app resolves asynchronously.
// Unrecognized URLs are ignored, never navigated.

/** Project ids the API mints (nanoid/uuid-style) — conservative charset guard. */
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/

/** Guard against absurd paths. */
const MAX_PATH_LENGTH = 4096

/**
 * A deep-link path must be ABSOLUTE. This used to say "transport, not validation — the app
 * re-checks", and nothing re-checked: `resolveProjectByPath` normalizes with `path.normalize`,
 * which does not make a path absolute, then finds-or-CREATES a project with whatever it was
 * handed. So `localix://open?path=../../etc` minted a project whose `workingDir` is relative —
 * incoherent by construction, since every tool would resolve it against whatever cwd it
 * happens to run in.
 *
 * Windows forms count too: this parser is shared by every desktop platform the Tauri shell
 * runs on, and a drive-relative `C:foo` is as broken as `../foo`.
 */
function isAbsolutePath(value: string): boolean {
  if (value.startsWith('/')) return true // POSIX, and UNC's leading slashes
  if (value.startsWith('\\\\')) return true // \\server\share (UNC)
  return /^[A-Za-z]:[\\/]/.test(value) // C:\… or C:/… — but NOT drive-relative C:foo
}

/**
 * Control characters have no place in a path that arrives from OUTSIDE the app (a web page, a
 * mail client, another program can all hand the OS a `localix://` URL). A NUL truncates the
 * path for anything that reaches libc, so what the user is shown and what gets opened can
 * differ.
 */
function hasControlChars(value: string): boolean {
  for (const char of value) {
    const code = char.codePointAt(0)
    if (code !== undefined && (code < 0x20 || code === 0x7f)) return true
  }
  return false
}

/**
 * A parsed deep link. Most links address a static SPA hash route (`route`); the
 * `open` link carries a filesystem path the app must resolve via the server
 * before it knows where to navigate.
 */
export type DeepLinkIntent =
  | { kind: 'route'; hash: string }
  | { kind: 'open'; path: string }
  /** A tab the UI navigation opens (`localix://ui/work-item/…`), read-only like any link. */
  | { kind: 'ui'; uri: string }

/**
 * Parse a `localix://…` URL into a structured intent, or null when the URL is not
 * part of the supported grammar. Pure — the caller performs any navigation / async
 * resolution. This is the single source of truth for the deep-link grammar.
 */
export function parseDeepLink(rawUrl: string): DeepLinkIntent | null {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  if (url.protocol !== 'localix:') return null
  // localix://project/<id> parses as host "project" + pathname "/<id>".
  const segments = url.pathname.split('/').filter(Boolean)
  if (url.hostname === 'project' && segments.length === 1) {
    const projectId = segments[0]!
    if (ID_RE.test(projectId)) return { kind: 'route', hash: `#/project/${projectId}` }
  }
  // A tab, such as the store's Add catalog dialog: the UI's own location registry validates the
  // rest. Only work-item addresses come in from outside; settings and actions do not.
  if (url.hostname === 'ui' && segments[0] === 'work-item' && segments.length >= 2) {
    if (rawUrl.length > MAX_PATH_LENGTH || hasControlChars(rawUrl)) return null
    return { kind: 'ui', uri: rawUrl }
  }
  if (url.hostname === 'open' && segments.length === 0) {
    const path = url.searchParams.get('path') ?? ''
    if (!path || path.length > MAX_PATH_LENGTH) return null
    if (!isAbsolutePath(path) || hasControlChars(path)) return null
    return { kind: 'open', path }
  }
  return null
}
