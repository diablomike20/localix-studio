/**
 * What passes between this host and Studio's chat pages besides the core's own messages: the
 * things only Studio's window does (open a file or a diff in its editor, put text in a terminal,
 * copy, pick files, open a chat in a panel of its own, show a notice or the daemon's status).
 * The core's `HostMessage`s and the pages' `Intent`s are Localix Code's contracts, unchanged.
 */
import type { ContextRef, HostMessage, Lines, Route, SessionId } from '@localix-ai/code-contracts'
import type { StatusView } from '@localix-ai/code-core'

export type StudioCommand =
  | {
      readonly kind: 'file.open'
      readonly path: string
      readonly lines: Lines | null
      readonly side: boolean
    }
  | { readonly kind: 'file.reveal'; readonly path: string }
  | {
      readonly kind: 'diff'
      readonly path: string
      readonly title: string
      readonly before: string
      readonly after: string
    }
  | {
      readonly kind: 'changes'
      readonly title: string
      readonly files: readonly {
        readonly path: string
        readonly before: string
        readonly after: string
      }[]
    }
  | { readonly kind: 'text.show'; readonly title: string; readonly text: string }
  | {
      readonly kind: 'image.open'
      readonly mime: string
      readonly data: string
      readonly name: string | null
    }
  | { readonly kind: 'ref.show'; readonly ref: ContextRef }
  | { readonly kind: 'code.insert'; readonly text: string }
  | { readonly kind: 'code.file'; readonly text: string; readonly language: string | null }
  | { readonly kind: 'code.terminal'; readonly text: string }
  | { readonly kind: 'copy'; readonly text: string }
  /** Pick files from disk; the page inserts them as chips itself. */
  | { readonly kind: 'attach' }
  /** Open this chat in a panel of its own. */
  | { readonly kind: 'open-chat'; readonly route: Route }
  | {
      readonly kind: 'notify'
      readonly level: 'info' | 'warning' | 'error'
      readonly text: string
      readonly session: SessionId | null
    }
  | { readonly kind: 'status'; readonly status: StatusView }

/** One chat page as this host reaches it: the core's messages and Studio's commands. */
export interface ChatPage {
  post(message: HostMessage): void
  command(command: StudioCommand): void
}
