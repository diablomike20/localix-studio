import { describe, expect, test } from 'bun:test'

import { GLOBAL_SCOPE } from '@/entities/workspace-grid/model'
import { syncGridProject } from './useGridProjectSync'

function fakeGrid(items: Record<string, { kind: string; scope?: string }> = {}) {
  const calls: string[] = []
  return {
    calls,
    grid: {
      items: items as never,
      setActiveScope: (scope: string) => void calls.push(`scope:${scope}`),
      openChat: (project: string) => void calls.push(`chat:${project}`),
    },
  }
}

describe('syncGridProject', () => {
  test('a project shown for the first time without a chat opens one, then shows its scope', () => {
    const { grid, calls } = fakeGrid()
    expect(syncGridProject(grid, 'p1', null)).toBe('p1')
    expect(calls).toEqual(['chat:p1', 'scope:p1'])
  })

  test('a project that already has a chat tab only becomes the visible scope', () => {
    const { grid, calls } = fakeGrid({ 'chat:p1': { kind: 'chat', scope: 'p1' } })
    syncGridProject(grid, 'p1', null)
    expect(calls).toEqual(['scope:p1'])
  })

  test('the same project again does not reopen a chat the person closed', () => {
    const { grid, calls } = fakeGrid()
    syncGridProject(grid, 'p1', 'p1')
    expect(calls).toEqual(['scope:p1'])
  })

  test('no project shows the app-level scope', () => {
    const { grid, calls } = fakeGrid()
    expect(syncGridProject(grid, null, 'p1')).toBeNull()
    expect(calls).toEqual([`scope:${GLOBAL_SCOPE}`])
  })
})
