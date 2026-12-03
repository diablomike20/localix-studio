import { SettingsPage, SettingsSection } from './SettingsScaffold'
import { NotificationsSection } from './NotificationsSection'
import { TypographySection } from './typography/TypographySection'
import { ThemeField } from './ThemeField'
import { TransparencyField } from './TransparencyField'
import { Select, type SelectOption } from '@localixai/kit/select'
import {
  setRailRecentsMode,
  useRailRecentsMode,
  type RailRecentsMode,
} from '@/shared/lib/railRecentsPref'

// What each mode does is the option's own line, not a sentence beside the field that only ever
// described the CURRENT mode — so choosing meant picking one to find out what it did.
const RECENTS_MODE_OPTIONS: SelectOption[] = [
  {
    value: 'hover',
    label: 'Collapsed — reveal on hover',
    description: 'One rail slot however deep the history runs; it marks the view you have open.',
  },
  {
    value: 'expanded',
    label: 'Always expanded',
    description: 'Every remembered view takes its own slot in the rail.',
  },
  {
    value: 'off',
    label: 'Hidden',
    description: 'Still recorded — switch back to see them again.',
  },
]

function RailRecentsField() {
  const mode = useRailRecentsMode()
  return (
    <SettingsSection
      anchor="prefs-rail-recents"
      scope="device"
      title="Recent views"
      description="Choose how the last ten mini app views appear in the rail."
      actions={
        <Select
          size="xl"
          className="w-full @xl:w-64"
          contentClassName="w-80"
          value={mode}
          onValueChange={(next) => setRailRecentsMode(next as RailRecentsMode)}
          options={RECENTS_MODE_OPTIONS}
          aria-label="Recent views in the rail"
        />
      }
    />
  )
}

export function PreferencesSettings() {
  return (
    <SettingsPage
      title="Preferences"
      description="Make the workspace comfortable for the way you work."
    >
      <SettingsSection
        anchor="prefs-typography"
        title="Appearance"
        description="Choose your theme, interface font, and code appearance."
      >
        <TypographySection
          leading={
            <>
              <ThemeField />
              <TransparencyField />
            </>
          }
        />
      </SettingsSection>

      <RailRecentsField />

      <NotificationsSection />
    </SettingsPage>
  )
}
