import type { NotificationChannel, NotificationContext, NotificationEnvelope } from './contracts'
import { DEFAULT_NOTIFICATION_PREFERENCES } from './contracts'

/**
 * Which facts are worth interrupting for: errors, plus everything WAITING on the person rather
 * than reporting to them. The producer says which facts wait on the person by filing them as
 * `human-input`, so a new kind of waiting interrupts by being filed correctly.
 */
function needsReaction(envelope: NotificationEnvelope): boolean {
  const { severity, category } = envelope.event
  return severity === 'error' || category === 'human-input'
}

/** Pure policy decision shared by every window that delivers notifications. */
export function notificationChannels(
  envelope: NotificationEnvelope,
  context: NotificationContext,
  available: ReadonlySet<NotificationChannel>,
): ReadonlySet<NotificationChannel> {
  const channels = new Set<NotificationChannel>()
  // Durable history is not an interruption: it is kept through focus, quiet mode AND the TTL, so a
  // fact that happened while nobody was connected is still on record when someone comes back.
  if (available.has('history') && envelope.event.persistence === 'durable') channels.add('history')

  // Past the TTL, the RECORD stands but the interruption does not: an old fact replayed on
  // reconnect must not raise a banner.
  if (context.now - envelope.occurredAt > envelope.event.ttlMs) return channels

  if (context.quiet) return channels
  if (!needsReaction(envelope)) return channels
  const condition = context.condition ?? DEFAULT_NOTIFICATION_PREFERENCES.condition
  if (condition === 'off') return channels

  // `always` deliberately opts into an interruption even while viewing the source. Unknown focus
  // delegates to the transport's last-moment check.
  if (condition === 'unfocused' && context.focused === true) return channels

  if (available.has('toast')) channels.add('toast')
  if (available.has('native')) channels.add('native')
  return channels
}
