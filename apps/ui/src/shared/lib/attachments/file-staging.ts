import { mediaTypeForPath } from '@localixai/mini-app-sdk/ui/file-types'
import type { MessageAttachment, PendingAttachment } from '@/shared/lib/attachment'

/** Image types a browser previews and the chat carries as an image part. */
const IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
const IMAGE_EXT = /\.(png|jpe?g|gif|webp)$/i

/** Extensions read as text: code, config and prose, inlined so the note quotes them. */
const TEXT_EXT =
  /\.(txt|md|markdown|mdx|rst|json|jsonc|ya?ml|toml|ini|cfg|conf|env|csv|tsv|log|html?|xml|svg|css|scss|less|tsx?|jsx?|mjs|cjs|vue|svelte|py|rb|go|rs|java|kt|kts|c|h|cpp|cc|hpp|cs|php|swift|m|mm|sh|bash|zsh|fish|sql|graphql|gql|proto|dockerfile|makefile|gradle|lua|r|jl|dart|ex|exs|erl|clj|scala|hs|elm|pl|ps1)$/i

/** Text from this size on is named rather than pasted whole into the chat's input. */
const INLINE_TEXT_BYTES = 50 * 1024

const isImage = (file: File) => IMAGE_MIME.has(file.type) || IMAGE_EXT.test(file.name)
const isAudio = (file: File) => file.type.startsWith('audio/')
const isText = (file: File) =>
  file.type.startsWith('text/') || TEXT_EXT.test(file.name) || file.type === 'application/json'

/** The browser's type, else the one its name implies; octet-stream rather than a guess. */
const mediaTypeOf = (file: File) =>
  file.type || mediaTypeForPath(file.name) || 'application/octet-stream'

let idCounter = 0
function nextId(): string {
  idCounter += 1
  return `att-${Date.now().toString(36)}-${idCounter}`
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsDataURL(file)
  })
}

function readAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsText(file)
  })
}

/** Images and audio get a preview the tray shows; revoke it on removal or clear. */
function staged(file: File, attachment: MessageAttachment): PendingAttachment {
  const previewable = attachment.kind === 'image' || attachment.kind === 'audio'
  return {
    id: nextId(),
    attachment,
    ...(previewable ? { previewUrl: URL.createObjectURL(file) } : {}),
  }
}

/**
 * Stage one browser File the way the chat takes it (`attachmentParts`): an image with its bytes,
 * small text as text, anything else by name alone, so its bytes are never read. Throws when a
 * file that must be read cannot be.
 */
async function fileToAttachment(file: File): Promise<PendingAttachment> {
  const meta = { name: file.name, size: file.size, mediaType: mediaTypeOf(file) }
  if (isImage(file)) return staged(file, { kind: 'image', ...meta, data: await readAsBase64(file) })
  if (isAudio(file)) return staged(file, { kind: 'audio', ...meta })
  if (isText(file) && file.size < INLINE_TEXT_BYTES) {
    const text = await readAsText(file)
    return staged(file, { kind: 'text', text, name: file.name, size: file.size })
  }
  return staged(file, { kind: 'file', ...meta })
}

/**
 * Read many files into staged attachments, each on its own: one unreadable file must not discard
 * the others (nor leak their preview URLs). `rejected` names each file left out and why.
 */
export async function filesToAttachments(
  files: File[],
): Promise<{ pending: PendingAttachment[]; rejected: string[] }> {
  const settled = await Promise.allSettled(files.map(fileToAttachment))
  const pending: PendingAttachment[] = []
  const rejected: string[] = []
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') pending.push(result.value)
    else {
      const reason = result.reason instanceof Error ? result.reason.message : 'could not be read'
      rejected.push(`${files[i]!.name}: ${reason}`)
    }
  })
  return { pending, rejected }
}
