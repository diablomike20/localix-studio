import type { SettingsIndexEntry } from './settingsIndex'

export const SYSTEM_SETTINGS_INDEX: SettingsIndexEntry[] = [
  // System — the app itself: updates and the terminal command
  {
    id: 'system.updates',
    tab: 'system',
    tabLabel: 'System',
    title: 'Updates',
    description: 'Version and update check.',
    anchor: 'system-updates',
  },
  {
    id: 'system.cli',
    tab: 'system',
    tabLabel: 'System',
    title: 'Command line',
    description:
      'Install the localix command so you can open projects and files from your terminal.',
    keywords: ['cli', 'command line', 'terminal', 'localix', 'shell', 'path', 'install'],
    anchor: 'system-cli',
  },
]
