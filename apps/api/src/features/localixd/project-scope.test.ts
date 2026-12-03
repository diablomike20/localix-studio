import { describe, expect, it } from 'bun:test'

import type { HostMessage, ViewState } from '@localix-ai/code-contracts'

import { scopedToFolder, workspaceOf } from './project-scope'

const everyProject = workspaceOf(['/u/.localix/apps/kanban', '/u/Projects/release-studio'])

describe("a chat page sees its own project's folder", () => {
  it('a snapshot offers the page its project alone, so a new chat starts there', () => {
    const state = { workspace: everyProject, sessions: [] } as unknown as ViewState
    const message: HostMessage = { type: 'ops', ops: [{ op: 'snapshot', state }] }
    const scoped = scopedToFolder(message, '/u/Projects/release-studio')
    expect(scoped).toEqual({
      type: 'ops',
      ops: [
        {
          op: 'snapshot',
          state: { ...state, workspace: workspaceOf(['/u/Projects/release-studio']) },
        },
      ],
    })
  })

  it('a change of the projects keeps the page on its own folder', () => {
    const message: HostMessage = {
      type: 'ops',
      ops: [{ op: 'workspace', workspace: everyProject }],
    }
    expect(scopedToFolder(message, '/u/Projects/release-studio')).toEqual({
      type: 'ops',
      ops: [{ op: 'workspace', workspace: workspaceOf(['/u/Projects/release-studio']) }],
    })
  })

  it('leaves every other message as the core sent it', () => {
    const route: HostMessage = { type: 'show', screen: 'history' }
    expect(scopedToFolder(route, '/u/Projects/release-studio')).toBe(route)
  })
})
