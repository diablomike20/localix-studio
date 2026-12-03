import type { DraftPart } from '@localix-ai/code-contracts'

/**
 * Evidence the workbench captures with a comment: a picked element's screenshot, a dropped or
 * pasted file. Owned by the UI; it reaches the chat as draft parts (`attachmentParts`).
 *
 * `path` names a file already on disk and carries no bytes; `data` is base64 without a
 * `data:` prefix; `mediaId` names bytes the API's media store keeps.
 */
export type MessageAttachment =
  | { kind: 'path'; path: string; mediaType: string; name: string; size: number }
  | {
      kind: 'image'
      mediaType: string
      data?: string
      mediaId?: string
      name: string
      size: number
    }
  | {
      kind: 'video'
      mediaType: string
      data?: string
      mediaId?: string
      name: string
      size: number
    }
  | { kind: 'file'; mediaType: string; data?: string; mediaId?: string; name: string; size: number }
  | {
      kind: 'audio'
      mediaType: string
      data?: string
      mediaId?: string
      name: string
      size: number
      durationMs?: number
    }
  | { kind: 'text'; name: string; text: string; size: number; path?: string; lineCount?: number }

/**
 * An attachment staged on a comment draft but not yet sent: the attachment, a stable id for keys
 * and removal, and for media an object-URL preview, revoked on removal or clear.
 */
export interface PendingAttachment {
  id: string
  attachment: MessageAttachment
  previewUrl?: string
}

/**
 * What the chat composer takes for an attachment: an image with its bytes as an image, a file on
 * disk as a file chip, text as text. Media the chat cannot carry (stored video, audio, binary
 * files) becomes a line naming it, so the note around it still reads.
 */
export function attachmentParts(attachment: MessageAttachment): DraftPart[] {
  switch (attachment.kind) {
    case 'path':
      return [{ kind: 'ref', ref: { kind: 'file', path: attachment.path, lines: null } }]
    case 'image':
      if (attachment.data) {
        return [
          {
            kind: 'image',
            mime: attachment.mediaType,
            data: attachment.data,
            name: attachment.name,
          },
        ]
      }
      return [{ kind: 'text', text: `[image: ${attachment.name}]` }]
    case 'text':
      return attachment.path
        ? [{ kind: 'ref', ref: { kind: 'file', path: attachment.path, lines: null } }]
        : [{ kind: 'text', text: `\n${attachment.name}:\n${attachment.text}\n` }]
    case 'video':
    case 'audio':
    case 'file':
      return [{ kind: 'text', text: `[${attachment.kind}: ${attachment.name}]` }]
  }
}
