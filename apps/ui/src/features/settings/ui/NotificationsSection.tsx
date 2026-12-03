import type { NotificationCondition } from '@localixai/notifications'
import { Select, type SelectOption } from '@localixai/kit/select'
import { useNotificationPrefs } from '@/shared/lib/notifications/prefs'
import { SettingsRow, SettingsRows, SettingsSection } from './SettingsScaffold'

const NOTIFICATION_CONDITION_OPTIONS: SelectOption[] = [
  { value: 'always', label: 'Always' },
  { value: 'unfocused', label: 'When app is inactive' },
  { value: 'off', label: 'Never' },
]

/** Settings → Preferences → Notifications: when an event may interrupt. */
export function NotificationsSection() {
  return (
    <SettingsSection
      anchor="prefs-notifications"
      title="Notifications"
      scope="device"
      description="Control interruptions. Events always remain in the Event Center."
    >
      <SettingsRows>
        <NotificationConditionRow />
      </SettingsRows>
    </SettingsSection>
  )
}

function NotificationConditionRow() {
  const condition = useNotificationPrefs((s) => s.condition)
  const setCondition = useNotificationPrefs((s) => s.setCondition)

  return (
    <SettingsRow layout="responsive">
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm font-medium text-foreground">Notify me</p>
        <p className="max-w-prose text-xs leading-5 text-text-soft text-pretty">
          Errors, and anything waiting on you.
        </p>
      </div>
      <Select
        size="xl"
        aria-label="When to notify"
        className="w-52 shrink-0 @max-xl:w-full"
        value={condition}
        options={NOTIFICATION_CONDITION_OPTIONS}
        onValueChange={(value) => setCondition(value as NotificationCondition)}
      />
    </SettingsRow>
  )
}
