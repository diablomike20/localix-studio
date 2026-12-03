import { Select } from '@localixai/kit/select'

import { useTheme, type ThemeMode } from '@/shared/theme/useTheme'
import { SettingsControlRow } from './SettingsScaffold'

const APPEARANCES = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

export function ThemeField() {
  const { themeMode, setThemeMode } = useTheme()
  return (
    <SettingsControlRow
      title="Theme"
      description="Appearance on this device. System follows your operating system."
    >
      <Select
        aria-label="Theme"
        size="xl"
        className="w-full @xl:w-44"
        contentClassName="w-64"
        value={themeMode}
        onValueChange={(next) => setThemeMode(next as ThemeMode)}
        options={APPEARANCES}
      />
    </SettingsControlRow>
  )
}
