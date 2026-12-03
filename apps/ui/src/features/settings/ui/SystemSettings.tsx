import { DesktopUpdateSection } from './DesktopUpdateSection'
import { ShellCommandRow } from './ShellCommandRow'
import { SettingsPage, SettingsRows, SettingsSection } from './SettingsScaffold'

/** Application maintenance: the desktop update and the command line. */
export function SystemSettings() {
  return (
    <SettingsPage title="System" description="Application maintenance and the command line.">
      <div className="space-y-8">
        <DesktopUpdateSection />
        <SettingsSection
          anchor="system-cli"
          title="Command line"
          scope="device"
          description="Install the localix command to open projects and files from your terminal."
        >
          <SettingsRows>
            <ShellCommandRow />
          </SettingsRows>
        </SettingsSection>
      </div>
    </SettingsPage>
  )
}
