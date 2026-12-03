import { beforeEach, describe, expect, test } from 'bun:test'
import type { LspDiagnostic } from '@/shared/api/contracts'
import { applyLspDiagnostics, applyLspServers, useLspState } from './lspState'

const diag = (message: string): LspDiagnostic =>
  ({
    message,
    severity: 1,
    range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
  }) as LspDiagnostic

describe('the language servers’ state per project', () => {
  beforeEach(() => useLspState.setState({ byProject: {} }))

  test('a file’s diagnostics replace its last ones, and an empty list clears the file', () => {
    applyLspDiagnostics('p1', '/a.ts', [diag('one'), diag('two')])
    applyLspDiagnostics('p1', '/a.ts', [diag('three')])
    expect(
      useLspState.getState().byProject.p1?.diagnostics['/a.ts']?.map((d) => d.message),
    ).toEqual(['three'])
    applyLspDiagnostics('p1', '/a.ts', [])
    expect(useLspState.getState().byProject.p1?.diagnostics).toEqual({})
  })

  test('projects do not see each other’s state', () => {
    applyLspDiagnostics('p1', '/a.ts', [diag('one')])
    applyLspServers('p2', [])
    expect(useLspState.getState().byProject.p2?.diagnostics).toEqual({})
    expect(Object.keys(useLspState.getState().byProject.p1?.diagnostics ?? {})).toEqual(['/a.ts'])
  })
})
