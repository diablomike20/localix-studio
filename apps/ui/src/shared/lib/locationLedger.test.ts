import { describe, expect, test } from 'bun:test'

import { projectOfPath } from './locationLedger'

describe('projectOfPath', () => {
  test('reads the project from a project route, with or without a section', () => {
    expect(projectOfPath('/project/PRJ-1')).toBe('PRJ-1')
    expect(projectOfPath('/project/PRJ-1/files')).toBe('PRJ-1')
  })

  test('the index and other routes show no project', () => {
    expect(projectOfPath('/')).toBeNull()
    expect(projectOfPath('/grid-preview')).toBeNull()
  })
})
