/**
 * The app's links as TEXT — `@file:src/a.ts`, `@folder:src`, or a bare `localix://…` URI — turned
 * into the target a drag of that thing carries. A surface that takes a link (a mini app board) does
 * not learn the token grammar itself: it reaches mini apps through `@localixai/kit/context-links`.
 */

export interface LinkTarget {
  kind: 'file' | 'resource'
  /** The token as written. */
  token: string
  label: string
  uri?: string
  attributes?: Record<string, string>
}

export interface TextLink {
  kind: 'context'
  source: 'drag'
  target: LinkTarget
}

export interface TextLinks {
  links: TextLink[]
  /** The text is nothing but links: a surface may take it as those things, not as prose. */
  onlyLinks: boolean
}

const LOCALIX_URI = /^localix:\/\/\S+$/u
/** Trailing punctuation a sentence puts after a link: not part of it. */
const TRAILING = /[.,;:!?)\]]+$/u

const baseName = (path: string) => path.replace(/\/+$/u, '').split('/').pop() || path

function targetOfWord(word: string): LinkTarget | null {
  const bare = word.replace(TRAILING, '')
  if (LOCALIX_URI.test(bare)) return { kind: 'resource', token: bare, label: bare, uri: bare }
  const match = /^@(file|folder):(.+)$/u.exec(bare)
  if (!match) return null
  const [, kind, raw] = match
  // A folder is a `file` target whose path ends in `/`, the shape the file tree's drag carries.
  const path = kind === 'folder' && !raw!.endsWith('/') ? `${raw}/` : raw!
  return { kind: 'file', token: bare, label: baseName(path), attributes: { path } }
}

/** Every link in `text`, in order and once each, as the targets a drag of each would carry. */
export function linksInText(text: string): TextLinks {
  const seen = new Set<string>()
  const links: TextLink[] = []
  let prose = false
  for (const word of text.split(/\s+/u).filter(Boolean)) {
    const target = targetOfWord(word)
    if (!target) {
      prose = true
      continue
    }
    if (seen.has(target.token)) continue
    seen.add(target.token)
    links.push({ kind: 'context', source: 'drag', target })
  }
  return { links, onlyLinks: links.length > 0 && !prose }
}
