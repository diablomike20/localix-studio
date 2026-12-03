import { describe, expect, it } from 'bun:test'
import { localixUiUri, settingsUiUri } from '@localixai/mini-app-sdk/navigation'

import { recoveryAction } from './recovery'

describe('recovery actions', () => {
  it('opens a settings section, with its anchor', () => {
    expect(recoveryAction('open-settings:editor/language-servers')).toMatchObject({
      id: 'open-settings',
      label: 'Open settings',
      kind: 'navigate',
      uri: settingsUiUri('editor', { anchor: 'language-servers' }),
    })
  })

  it('opens a Store page, keeping a slash inside the id', () => {
    expect(recoveryAction('open-store:mini-app/acme/board', 'Open mini app')).toMatchObject({
      label: 'Open mini app',
      uri: localixUiUri('work-item', ['store'], { kind: 'mini-app', id: 'acme/board' }),
    })
  })

  it('refuses a recovery with no destination', () => {
    expect(() => recoveryAction('open-store:')).toThrow('Not a recovery')
  })
})
