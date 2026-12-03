// Pure helpers for file MENTIONS in Markdown — link-only `@path` references the renderer draws
// as clickable chips. Kept free of React / markdown imports so the matching rules stay
// unit-testable.
import { baseName } from '@localixai/mini-app-sdk/ui/utilities'

/** Trailing sentence punctuation stripped off a mention path (`see @a.ts.` works). */
const TRAILING_PUNCTUATION = /[.,;:!?)\]'"`]+$/

/** Looks like a workspace path worth linking: has a slash or a file extension. */
function looksLikePath(path: string): boolean {
  if (!path) return false
  return path.includes('/') || /\.[a-z0-9]+$/i.test(path)
}

/**
 * Matches an `@path` mention: an `@` at a word boundary followed by a
 * non-whitespace run. Non-path-looking tokens (e.g. `@someone`) are rejected by `mentionPathOf`.
 */
export const FILE_MENTION_RE = /(^|\s)@([^\s@]+)/g

/** Extracts the clean path from the raw token after `@`, or null if not a mention. */
export function mentionPathOf(rawAfterAt: string): string | null {
  const path = rawAfterAt.replace(TRAILING_PUNCTUATION, '')
  return looksLikePath(path) ? path : null
}

/** Short chip label for a mention path (its basename; folders keep a trailing `/`). */
export function mentionLabel(path: string): string {
  return path.endsWith('/') ? `${baseName(path)}/` : baseName(path)
}
