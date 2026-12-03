import type { SettingsTabId } from '@/shared/routing/routes'

/** Ordered by task: personal defaults, agent work, security, then application maintenance. */
export const SETTINGS_SECTIONS = [
  {
    id: 'preferences',
    label: 'Preferences',
    group: 'Personal',
    description: 'Fonts, navigation and notifications',
  },
  {
    id: 'editor',
    label: 'Editor',
    group: 'Personal',
    description: 'Editing, saving and code appearance',
  },
  {
    id: 'shortcuts',
    label: 'Shortcuts',
    group: 'Personal',
    description: 'Keyboard commands and chords',
  },
  {
    id: 'project',
    label: 'Project',
    group: 'Workspace',
    description: 'Project name and folder',
  },
  {
    id: 'system',
    label: 'System',
    group: 'Application',
    description: 'Updates and the command line',
  },
] as const

export function primarySettingsSection(tab: SettingsTabId): string {
  if (typeof tab === 'object') return 'project'
  return tab
}
