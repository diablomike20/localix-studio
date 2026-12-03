import { create } from 'zustand'
import {
  parseNotificationPreferences,
  type NotificationCondition,
  type NotificationPreferences,
} from '@localixai/notifications'
import { loadJSON, saveJSON } from '@localixai/mini-app-sdk/ui/storage'

const LS_KEY = 'localix_notification_prefs_v1'

interface PersistedNotificationPrefs extends NotificationPreferences {
  schemaVersion: 2
}

interface PrefsState extends NotificationPreferences {
  setCondition: (condition: NotificationCondition) => void
}

/** This device's interruption preference; a stored copy with fields it no longer has still loads. */
export const useNotificationPrefs = create<PrefsState>((set) => ({
  ...parseNotificationPreferences(loadJSON<unknown>(LS_KEY)),
  setCondition: (condition) => {
    set({ condition })
    saveJSON(LS_KEY, { schemaVersion: 2, condition } satisfies PersistedNotificationPrefs)
  },
}))

/** Non-React read for composition roots and the toast compatibility shim. */
export function notificationPreferences(): NotificationPreferences {
  const { condition } = useNotificationPrefs.getState()
  return { condition }
}
