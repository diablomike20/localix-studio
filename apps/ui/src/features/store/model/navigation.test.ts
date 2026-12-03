import { describe, expect, test } from 'bun:test'
import { parseSection, storeNav } from './navigation'

describe('the Store’s sections', () => {
  test('a link lands on its shelf, and Sources is its own page', () => {
    expect(parseSection('package:plugin')).toBe('package:plugin')
    expect(parseSection('capability:agent')).toBe('capability:agent')
    expect(parseSection('sources')).toBe('sources')
    expect(parseSection('package:skill')).toBeNull()
  })

  test('every package kind has its shelf even when nothing is on it; an empty component shelf does not', () => {
    const ids = storeNav({ shelves: {} } as never).catalog.map((tab) => tab.id)
    expect(ids).toEqual(['discover', 'package:mini-app', 'package:plugin'])
  })

  test('a component kind some listing gives gets its shelf', () => {
    const nav = storeNav({ shelves: { 'capability:skill': 3, 'capability:hook': 1 } } as never)
    expect(nav.catalog.map((tab) => tab.id)).toContain('capability:skill')
    expect(nav.more.map((tab) => tab.id)).toContain('capability:hook')
  })
})
