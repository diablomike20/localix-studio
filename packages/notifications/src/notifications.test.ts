import { describe, expect, it } from 'bun:test'
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  parseNotificationPreferences,
  type NotificationChannel,
  type NotificationEnvelope,
  type NotificationEvent,
} from './contracts'
import { notificationChannels } from './policy'

const channels = (...values: NotificationChannel[]) => new Set(values)
const ALL = channels('history', 'toast', 'native')

function context(over: Partial<Parameters<typeof notificationChannels>[1]> = {}) {
  return { now: 1_000, focused: false as boolean | 'unknown', quiet: false, ...over }
}

function envelope(over: Partial<NotificationEvent> = {}, occurredAt = 1_000): NotificationEnvelope {
  return {
    id: 'e1',
    occurredAt,
    event: {
      topic: 'terminal.finished',
      severity: 'success',
      title: 'Terminal finished',
      persistence: 'durable',
      dedupeKey: 'terminal.finished:t1',
      ttlMs: 10 * 60_000,
      ...over,
    },
  }
}

describe('notification policy', () => {
  const failed = envelope({ severity: 'error', title: 'Terminal exited (1)' })

  it('retains durable history but suppresses interruptions when focused or quiet', () => {
    expect([...notificationChannels(failed, context({ focused: true }), ALL)]).toEqual(['history'])
    expect([...notificationChannels(failed, context({ quiet: true }), ALL)]).toEqual(['history'])
  })

  it('records routine success without interrupting', () => {
    const routine = envelope()
    expect([...notificationChannels(routine, context({ condition: 'always' }), ALL)]).toEqual([
      'history',
    ])
  })

  it('keeps an ephemeral fact out of history', () => {
    const passing = envelope({ severity: 'error', persistence: 'ephemeral' })
    expect([...notificationChannels(passing, context(), ALL)]).toEqual(['toast', 'native'])
  })

  it('interrupts for errors, and for what waits on the person by its category', () => {
    expect([...notificationChannels(failed, context(), ALL)]).toEqual([
      'history',
      'toast',
      'native',
    ])
    const waiting = envelope({ topic: 'application.notification', category: 'human-input' })
    expect([...notificationChannels(waiting, context(), channels('history', 'native'))]).toEqual([
      'history',
      'native',
    ])
    // The same fact without the category is reporting, not waiting: no interruption.
    const reporting = envelope({ topic: 'application.notification', severity: 'warning' })
    expect([...notificationChannels(reporting, context(), ALL)]).toEqual(['history'])
  })

  it('applies always | unfocused | off only to interruptions, never durable history', () => {
    expect([
      ...notificationChannels(failed, context({ focused: true, condition: 'always' }), ALL),
    ]).toEqual(['history', 'toast', 'native'])
    expect([
      ...notificationChannels(failed, context({ focused: true, condition: 'unfocused' }), ALL),
    ]).toEqual(['history'])
    expect([...notificationChannels(failed, context({ condition: 'off' }), ALL)]).toEqual([
      'history',
    ])
  })

  it('keeps an expired fact on record without interrupting for it', () => {
    const old = envelope({ severity: 'error', ttlMs: 500 }, 0)
    expect([...notificationChannels(old, context({ now: 1_000 }), ALL)]).toEqual(['history'])
  })
})

describe('notification preferences contract', () => {
  it('uses conservative defaults', () => {
    expect(parseNotificationPreferences(undefined)).toEqual(DEFAULT_NOTIFICATION_PREFERENCES)
    expect(parseNotificationPreferences({ osNotifications: false })).toEqual(
      DEFAULT_NOTIFICATION_PREFERENCES,
    )
  })

  it('retains a valid condition and rejects a malformed one', () => {
    expect(parseNotificationPreferences({ condition: 'always' })).toEqual({ condition: 'always' })
    expect(parseNotificationPreferences({ condition: 'sometimes' })).toEqual(
      DEFAULT_NOTIFICATION_PREFERENCES,
    )
  })
})
