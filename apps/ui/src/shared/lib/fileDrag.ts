/**
 * Dragging files between Studio's surfaces and into the chat: the standard `text/uri-list` of
 * `file://` URIs, which the shared chat's composer, the terminal and other apps all read, plus the
 * plain paths for a drop that only takes text.
 */

export const FILE_URI_LIST = 'text/uri-list'

/** A `file://` URI for an absolute path, each segment encoded. */
export function fileUri(path: string): string {
  const posix = path.replaceAll('\\', '/')
  const absolute = posix.startsWith('/') ? posix : `/${posix}`
  return `file://${absolute.split('/').map(encodeURIComponent).join('/')}`
}

/** The absolute path a `file://` URI names, or null for any other URI. */
export function pathOfFileUri(uri: string): string | null {
  if (!uri.startsWith('file://')) return null
  try {
    const path = decodeURIComponent(new URL(uri).pathname)
    return /^\/[A-Za-z]:\//.test(path) ? path.slice(1) : path
  } catch {
    return null
  }
}

/** Put absolute paths on a drag as a URI list and as text. */
export function setFileDrag(dt: DataTransfer, paths: readonly string[], plainText?: string): void {
  dt.setData(FILE_URI_LIST, paths.map(fileUri).join('\r\n'))
  dt.setData('text/plain', plainText ?? paths.join('\n'))
}

/** The absolute paths a drag's URI list carries; comment lines and other schemes are skipped. */
export function readFileDrag(dt: Pick<DataTransfer, 'getData'>): string[] {
  return dt
    .getData(FILE_URI_LIST)
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .flatMap((uri) => pathOfFileUri(uri) ?? [])
}
