/**
 * Every topic, once. The type below and the server's wire validation
 * (`apps/api/src/features/notifications/contracts.ts`) both derive from this list, so a topic
 * added here cannot be accepted by one side and rejected by the other.
 *
 * - `terminal.finished`: a terminal's process exited.
 * - `application.notification`: what the app reports about itself (an install, a condition).
 */
export const NOTIFICATION_TOPICS = ['terminal.finished', 'application.notification'] as const
export type NotificationTopic = (typeof NOTIFICATION_TOPICS)[number]
export type NotificationSeverity = 'info' | 'success' | 'warning' | 'error'
export type NotificationPersistence = 'ephemeral' | 'durable'
export type NotificationChannel = 'history' | 'toast' | 'native'
export type NotificationCondition = 'always' | 'unfocused' | 'off'

/** Surface-neutral user policy. Hosts own storage and transport construction. */
export interface NotificationPreferences {
  condition: NotificationCondition
}

/** Conservative: do not interrupt an active user. */
export const DEFAULT_NOTIFICATION_PREFERENCES: Readonly<NotificationPreferences> = Object.freeze({
  condition: 'unfocused',
})

const CONDITIONS: readonly NotificationCondition[] = ['always', 'unfocused', 'off']

/** Validate preferences. Invalid/partial external config falls back field-by-field. */
export function parseNotificationPreferences(raw: unknown): NotificationPreferences {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_NOTIFICATION_PREFERENCES }
  const value = raw as Record<string, unknown>
  return {
    condition: CONDITIONS.includes(value.condition as NotificationCondition)
      ? (value.condition as NotificationCondition)
      : DEFAULT_NOTIFICATION_PREFERENCES.condition,
  }
}

/**
 * What KIND of fact a notification is, independent of its topic. `human-input` is everything
 * waiting on the person: interruption policy keys on it, so a new waiting kind interrupts without
 * a topic list to update. The same vocabulary as the server journal's row category.
 */
export type NotificationCategory = 'human-input' | 'agent' | 'terminal' | 'system'

/** Domain payload: no React callback, Tauri command or terminal escape leaks in. */
export interface NotificationEvent {
  topic: NotificationTopic
  /** Absent on events built before categories existed; the policy then reads the severity alone. */
  category?: NotificationCategory
  severity: NotificationSeverity
  title: string
  body?: string
  persistence: NotificationPersistence
  dedupeKey: string
  /** How long the fact stays worth an interruption; the record itself outlives it. */
  ttlMs: number
}

export interface NotificationEnvelope {
  id: string
  occurredAt: number
  event: NotificationEvent
}

export interface NotificationContext {
  now: number
  /** true/false when a surface knows; unknown delegates focus policy to the transport. */
  focused: boolean | 'unknown'
  /** Quiet mode suppresses interruptive channels, never durable history. */
  quiet: boolean
  /** User interruption preference; absent preserves the conservative default. */
  condition?: NotificationCondition
}
