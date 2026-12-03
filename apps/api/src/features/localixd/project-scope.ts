/**
 * WHAT ONE CHAT PAGE IS SHOWN OF THE WORKSPACE. The shared chat core keeps one workspace, every
 * project's folder, the way an editor window keeps its folders. Studio's windows each show one
 * project, so a page drawn in a project's window is offered that project's folder alone: a new
 * chat there starts in it and its history lists that project's chats. Only what reaches the page
 * changes; the core's own state keeps every folder.
 */
import { basename } from 'node:path'

import type { HostMessage, ViewOp, WorkspaceView } from '@localix-ai/code-contracts'

/** Studio's projects as the core's workspace: the folders new chats start in. */
export const workspaceOf = (folders: readonly string[]): WorkspaceView => ({
  folders: folders.map((path) => ({ name: basename(path) || path, path })),
  problems: { errors: 0, warnings: 0 },
  changes: 0,
})

const scopeOp = (op: ViewOp, folder: string): ViewOp => {
  if (op.op === 'workspace') return { ...op, workspace: { ...op.workspace, ...only(folder) } }
  if (op.op === 'snapshot')
    return { ...op, state: { ...op.state, workspace: { ...op.state.workspace, ...only(folder) } } }
  return op
}

const only = (folder: string) => ({ folders: workspaceOf([folder]).folders })

/** The core's message as a page of the project in `folder` sees it. */
export function scopedToFolder(message: HostMessage, folder: string): HostMessage {
  if (message.type !== 'ops') return message
  return { ...message, ops: message.ops.map((op) => scopeOp(op, folder)) }
}
