import { describe, expect, it } from 'bun:test'
import { notificationNavTarget } from './navigate'
import type { NotificationEntry, NotificationOrigin } from './types'

function entry(origin: NotificationOrigin): NotificationEntry {
  return {
    id: 'a',
    topic: 'application.notification',
    category: 'system',
    severity: 'info',
    title: 'Hello',
    origin,
    ts: 1,
    read: false,
  }
}

describe('notificationNavTarget', () => {
  it('returns the project of the typed origin', () => {
    expect(notificationNavTarget(entry({ kind: 'project', projectId: 'project-1' }))).toBe(
      'project-1',
    )
  })

  it('does not infer navigation from application events', () => {
    expect(notificationNavTarget(entry({ kind: 'application' }))).toBeNull()
  })
})
