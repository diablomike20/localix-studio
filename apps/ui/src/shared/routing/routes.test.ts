import { describe, expect, test } from 'bun:test'

import { scopePath, isSectionId, parseSettingsTab } from './routes'

describe('scopePath', () => {
  test('a project, and the rail section open in it', () => {
    expect(scopePath('p1')).toBe('/project/p1')
    expect(scopePath('p1', 'files')).toBe('/project/p1/files')
    expect(scopePath('p1', null)).toBe('/project/p1')
  })
})

describe('isSectionId', () => {
  test('recognizes every core sidebar section', () => {
    expect(isSectionId('files')).toBe(true)
    expect(isSectionId('jobs')).toBe(false)
    expect(isSectionId('plugins')).toBe(false)
    expect(isSectionId('plan')).toBe(false)
    expect(isSectionId(undefined)).toBe(false)
  })
})

describe('parseSettingsTab', () => {
  test('projectId always wins as a project view', () => {
    expect(parseSettingsTab('permissions', 'p1')).toEqual({ kind: 'project', id: 'p1' })
  })
  test('valid string tab passes through, invalid/undefined → preferences', () => {
    expect(parseSettingsTab('preferences', undefined)).toBe('preferences')
    expect(parseSettingsTab('local-models', undefined)).toBe('preferences')
    expect(parseSettingsTab('bogus', undefined)).toBe('preferences')
    // Items are managed in the Store; Settings has no page of them to land on.
    for (const moved of ['agents', 'tools', 'skills', 'mcp', 'plugins', 'mini-apps'])
      expect(parseSettingsTab(moved, undefined)).toBe('preferences')
    expect(parseSettingsTab('rules', undefined)).toBe('preferences')
    expect(parseSettingsTab(undefined, undefined)).toBe('preferences')
  })
})
