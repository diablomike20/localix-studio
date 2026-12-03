import { describe, expect, test } from 'bun:test'

import { workItemRequestOf } from './useUiNavigation'

describe('the tab a work-item target opens', () => {
  const target = {
    kind: 'work-item' as const,
    workKind: 'game:board',
    id: 'game:board',
    title: 'Board',
  }

  test('a target opens in the project the navigation acts for', () => {
    expect(workItemRequestOf(target, 'P-B').scope).toBe('P-B')
  })

  test('with neither, the scope is null — the grid refuses a project kind instead of guessing', () => {
    expect(workItemRequestOf(target, null).scope).toBeNull()
  })
})
