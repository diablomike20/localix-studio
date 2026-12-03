import { Settings } from 'lucide-react'
import type { MiniAppUiHost } from '@localixai/mini-app-sdk/ui'
import { parseSettingsAnchorUri } from '@/shared/lib/settingsAnchors'

export function registerUi(host: MiniAppUiHost): void {
  host.anchors.register({
    id: 'settings',
    namespaces: ['settings'],
    icons: { settings: Settings },
    resolve: (uri) => {
      const target = parseSettingsAnchorUri(uri)
      return target ? { kind: 'settings', ...target } : null
    },
  })
}
