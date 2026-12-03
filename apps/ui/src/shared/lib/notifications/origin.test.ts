import { describe, expect, it } from 'bun:test'
import { originProject, routeEventOrigin } from './origin'

describe('event origin', () => {
  it('parses a project route into typed project provenance', () => {
    expect(routeEventOrigin('/project/p-1/files')).toEqual({ kind: 'project', projectId: 'p-1' })
    expect(routeEventOrigin('/settings')).toEqual({ kind: 'application' })
  })

  it('extracts the project from both project and resource origins', () => {
    expect(
      originProject({
        kind: 'resource',
        projectId: 'p-1',
        resourceKind: 'tool',
        resourceId: 'call-1',
      }),
    ).toBe('p-1')
    expect(originProject({ kind: 'project', projectId: 'p-2' })).toBe('p-2')
    expect(originProject({ kind: 'application' })).toBeNull()
  })
})
