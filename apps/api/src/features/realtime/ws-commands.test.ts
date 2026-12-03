import { describe, expect, it } from 'bun:test'

import { parseRealtimeCommand } from './ws-commands'

const POSITION = { line: 3, character: 7 }

describe('parseRealtimeCommand', () => {
  it('refuses an envelope without a request id, so nothing it carries is dispatched', () => {
    expect(parseRealtimeCommand({ t: 'workspace.watch', projectIds: ['p1'] })).toEqual({
      kind: 'invalid',
      reason: 'bad_request_id',
    })
    expect(parseRealtimeCommand(null)).toEqual({ kind: 'invalid', reason: 'bad_request_id' })
  })

  it('reads the project watch pair by project id', () => {
    expect(
      parseRealtimeCommand({ id: '1', t: 'workspace.watch', projectIds: ['p1', 'p2'] }),
    ).toEqual({ kind: 'workspace.watch', projectIds: ['p1', 'p2'] })
    expect(parseRealtimeCommand({ id: '2', t: 'workspace.unwatch', projectIds: ['p1'] })).toEqual({
      kind: 'workspace.unwatch',
      projectIds: ['p1'],
    })
  })

  it('refuses an empty, oversized or malformed watch declaration', () => {
    const tooMany = Array.from({ length: 65 }, (_, i) => `p${i}`)
    for (const projectIds of [[], tooMany, [''], 'p1', [1]]) {
      expect(parseRealtimeCommand({ id: '1', t: 'workspace.watch', projectIds })).toEqual({
        kind: 'invalid',
        reason: 'bad_payload',
      })
    }
  })

  it('carries a chat page message as it came, for the host to decode', () => {
    const message = { intent: 'send', text: 'hi', nested: { any: ['shape'] } }
    expect(parseRealtimeCommand({ id: '1', t: 'chat.page', view: 'v1', message })).toEqual({
      kind: 'chat.page',
      view: 'v1',
      project: null,
      message,
    })
    expect(
      parseRealtimeCommand({ id: '3', t: 'chat.page', view: 'v1', project: 'PRJ-2', message }),
    ).toMatchObject({ project: 'PRJ-2' })
    expect(parseRealtimeCommand({ id: '2', t: 'chat.closed', view: 'v1', returns: false })).toEqual(
      { kind: 'chat.closed', view: 'v1', returns: false },
    )
  })

  it('refuses a chat frame without its view, or with a view no page would name', () => {
    for (const body of [
      { t: 'chat.page', message: {} },
      { t: 'chat.page', view: '', message: {} },
      { t: 'chat.page', view: 'v'.repeat(201), message: {} },
      { t: 'chat.closed', view: 'v1' },
    ]) {
      expect(parseRealtimeCommand({ id: '1', ...body })).toEqual({
        kind: 'invalid',
        reason: 'bad_payload',
      })
    }
  })

  it('addresses every language-server command by project, not by chat session', () => {
    expect(
      parseRealtimeCommand({
        id: '1',
        t: 'lsp.hover',
        projectId: 'p1',
        file: '/a.ts',
        position: POSITION,
      }),
    ).toEqual({ kind: 'lsp.hover', projectId: 'p1', file: '/a.ts', position: POSITION })
    expect(
      parseRealtimeCommand({
        id: '2',
        t: 'lsp.open',
        projectId: 'p1',
        file: '/a.ts',
        content: 'x',
      }),
    ).toEqual({ kind: 'lsp.open', projectId: 'p1', file: '/a.ts', content: 'x' })
    // A session id is not an address any more: the command is refused, not run somewhere.
    expect(
      parseRealtimeCommand({
        id: '3',
        t: 'lsp.hover',
        sessionId: 's1',
        file: '/a.ts',
        position: POSITION,
      }),
    ).toEqual({ kind: 'invalid', reason: 'bad_payload' })
  })

  it('keeps the scope of a code action request', () => {
    const range = { start: POSITION, end: POSITION }
    expect(
      parseRealtimeCommand({
        id: '1',
        t: 'lsp.codeAction',
        projectId: 'p1',
        file: '/a.ts',
        range,
        kinds: ['source.organizeImports'],
        trigger: 'automatic',
      }),
    ).toEqual({
      kind: 'lsp.codeAction',
      projectId: 'p1',
      file: '/a.ts',
      range,
      kinds: ['source.organizeImports'],
      trigger: 'automatic',
    })
  })

  it('passes a command it does not know through with its envelope, for a mini app stream', () => {
    const envelope = { id: '1', t: 'tiles.subscribe', board: 'b1' }
    expect(parseRealtimeCommand(envelope)).toEqual({
      kind: 'unknown',
      t: 'tiles.subscribe',
      data: envelope,
    })
  })
})
