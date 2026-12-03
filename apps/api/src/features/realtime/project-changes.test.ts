import { describe, expect, test } from 'bun:test'

import { projectChangesConsumer, type ProjectChange } from './relay'

describe('projectChangesConsumer', () => {
  test('hands every project change on and ignores the other kinds', async () => {
    const seen: ProjectChange[] = []
    const handlers = projectChangesConsumer(async (change) => {
      seen.push(change)
    }) as unknown as Record<string, unknown>
    const onProject = handlers.project as (change: ProjectChange) => Promise<void>
    await onProject({ op: 'deleted', ref: { id: 'PRJ-1', userId: 'u' } })
    expect(seen).toEqual([{ op: 'deleted', ref: { id: 'PRJ-1', userId: 'u' } }])
    const others = Object.entries(handlers).filter(([kind]) => kind !== 'project')
    expect(others.length).toBeGreaterThan(0)
    expect(others.every(([, handler]) => handler === 'ignore')).toBe(true)
  })
})
